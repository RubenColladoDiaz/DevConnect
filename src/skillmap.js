const express = require('express');
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');

module.exports = function skillmapRouter({ db, mongo, secret }) {
  const router = express.Router();

  function query(sql, params) {
    return new Promise((resolve, reject) => {
      db.query(sql, params, (error, rows) => (error ? reject(error) : resolve(rows)));
    });
  }

  async function viewer(req, required = false) {
    const header = req.headers.authorization;
    if (!header) {
      if (required) throw Object.assign(new Error('Authentication required'), { status: 401 });
      return null;
    }
    if (!header.startsWith('Bearer ')) {
      throw Object.assign(new Error('Invalid authorization header'), { status: 401 });
    }
    let decoded;
    try {
      decoded = jwt.verify(header.slice(7), secret);
    } catch {
      throw Object.assign(new Error('Invalid or expired token'), { status: 401 });
    }
    if (typeof decoded.skillmapUid !== 'string') {
      throw Object.assign(new Error('Please sign in again to use SkillMap'), { status: 401 });
    }
    const users = await query('SELECT userId, username, skillmap_uid FROM users WHERE userId = ? AND skillmap_uid = ?', [
      decoded.userId, decoded.skillmapUid,
    ]);
    if (!users.length) throw Object.assign(new Error('User not found'), { status: 401 });
    return users[0];
  }

  function mapSummary(map) {
    return {
      id: map._id.toString(),
      name: map.name,
      description: map.description,
      published: map.published,
      nodeCount: map.nodes.length,
      updatedAt: map.updatedAt,
    };
  }

  function idParam(req) {
    if (!ObjectId.isValid(req.params.id)) {
      throw Object.assign(new Error('Invalid roadmap ID'), { status: 400 });
    }
    return new ObjectId(req.params.id);
  }

  function validMetadata(body) {
    return (
      typeof body.name === 'string' &&
      body.name.trim().length > 0 &&
      body.name.trim().length <= 100 &&
      typeof body.description === 'string' &&
      body.description.length <= 1000 &&
      typeof body.published === 'boolean'
    );
  }

  function validGraph(nodes, edges) {
    if (!Array.isArray(nodes) || nodes.length > 500 || !Array.isArray(edges) || edges.length > 2000) {
      return false;
    }
    const ids = new Set();
    for (const node of nodes) {
      if (
        !node ||
        typeof node.id !== 'string' ||
        node.id.length < 1 ||
        node.id.length > 100 ||
        ids.has(node.id) ||
        node.type !== 'updaterNode' ||
        !node.position ||
        !Number.isFinite(node.position.x) ||
        !Number.isFinite(node.position.y) ||
        !node.data ||
        typeof node.data.title !== 'string' ||
        node.data.title.length > 200 ||
        typeof node.data.description !== 'string' ||
        node.data.description.length > 2000 ||
        typeof node.data.category !== 'string' ||
        node.data.category.length > 100 ||
        !['PENDING', 'IN_PROGRESS', 'FINISHED'].includes(node.data.status) ||
        !['EASY', 'NORMAL', 'HARD'].includes(node.data.difficulty)
      ) {
        return false;
      }
      ids.add(node.id);
    }
    const edgeIds = new Set();
    for (const edge of edges) {
      if (
        !edge ||
        typeof edge.id !== 'string' ||
        edge.id.length < 1 ||
        edge.id.length > 100 ||
        edgeIds.has(edge.id) ||
        !ids.has(edge.source) ||
        !ids.has(edge.target)
      ) {
        return false;
      }
      edgeIds.add(edge.id);
    }
    return true;
  }

  router.get('/users/:username', async (req, res, next) => {
    try {
      const users = await query('SELECT skillmap_uid FROM users WHERE username = ?', [
        req.params.username,
      ]);
      if (!users.length) return res.status(404).json({ message: 'User not found' });
      if (!users[0].skillmap_uid) return res.json({ roadmaps: [] });
      const maps = await mongo()
        .collection('skillmaps')
        .find({ ownerUid: users[0].skillmap_uid, published: true })
        .sort({ updatedAt: -1 })
        .toArray();
      res.json({ roadmaps: maps.map(mapSummary) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const user = await viewer(req, true);
      const maps = await mongo()
        .collection('skillmaps')
        .find({ ownerUid: user.skillmap_uid })
        .sort({ updatedAt: -1 })
        .toArray();
      res.json({ roadmaps: maps.map(mapSummary) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const id = idParam(req);
      const user = await viewer(req);
      const map = await mongo().collection('skillmaps').findOne({ _id: id });
      if (!map || (!map.published && map.ownerUid !== user?.skillmap_uid)) {
        return res.status(404).json({ message: 'Roadmap not found' });
      }
      res.json({
        ...mapSummary(map),
        nodes: map.nodes,
        edges: map.edges,
        revision: map.revision,
        isOwner: map.ownerUid === user?.skillmap_uid,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const user = await viewer(req, true);
      if (!validMetadata(req.body) || !validGraph(req.body.nodes, req.body.edges)) {
        return res.status(400).json({ message: 'Invalid roadmap' });
      }
      const map = {
        ownerUid: user.skillmap_uid,
        name: req.body.name.trim(),
        description: req.body.description,
        published: req.body.published,
        nodes: req.body.nodes,
        edges: req.body.edges,
        revision: 0,
        updatedAt: new Date(),
      };
      await mongo().collection('skillmaps').insertOne(map);
      res.status(201).json(mapSummary(map));
    } catch (error) {
      next(error);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const id = idParam(req);
      const user = await viewer(req, true);
      const { name, description, published, nodes, edges, revision } = req.body;
      if (!validMetadata(req.body) || !validGraph(nodes, edges) || !Number.isInteger(revision) || revision < 0) {
        return res.status(400).json({ message: 'Invalid roadmap' });
      }
      const maps = mongo().collection('skillmaps');
      const result = await maps.updateOne(
        { _id: id, ownerUid: user.skillmap_uid, revision },
        {
          $set: { name: name.trim(), description, published, nodes, edges, updatedAt: new Date() },
          $inc: { revision: 1 },
        },
      );
      if (!result.matchedCount) {
        const owned = await maps.findOne({ _id: id, ownerUid: user.skillmap_uid });
        return res.status(owned ? 409 : 404).json({
          message: owned ? 'Roadmap changed elsewhere. Reload before saving.' : 'Roadmap not found',
        });
      }
      res.json({ revision: revision + 1 });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const user = await viewer(req, true);
      const result = await mongo()
        .collection('skillmaps')
        .deleteOne({ _id: idParam(req), ownerUid: user.skillmap_uid });
      if (!result.deletedCount) return res.status(404).json({ message: 'Roadmap not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.use((error, req, res, next) => {
    console.error('SkillMap API error:', error);
    res.status(error.status || 500).json({ message: error.status ? error.message : 'SkillMap service error' });
  });

  return router;
};
