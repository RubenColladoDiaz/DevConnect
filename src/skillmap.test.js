const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');
const createRouter = require('./skillmap');

test('roadmap privacy, ownership, graph persistence and revision conflicts', async (t) => {
  const secret = 'test-secret';
  const users = [
    { userId: 1, username: 'owner', skillmap_uid: 'owner-uid' },
    { userId: 2, username: 'visitor', skillmap_uid: 'visitor-uid' },
  ];
  const maps = [];
  const matches = (map, filter) => Object.entries(filter).every(([key, value]) =>
    key === '_id' ? map._id.equals(value) : map[key] === value);
  const collection = {
    find: (filter) => ({ sort: () => ({ toArray: async () => maps.filter((map) => matches(map, filter)) }) }),
    findOne: async (filter) => maps.find((map) => matches(map, filter)),
    insertOne: async (map) => { map._id = new ObjectId(); maps.push(map); },
    updateOne: async (filter, update) => {
      const map = maps.find((item) => matches(item, filter));
      if (!map) return { matchedCount: 0 };
      Object.assign(map, update.$set);
      map.revision += update.$inc.revision;
      return { matchedCount: 1 };
    },
    deleteOne: async (filter) => {
      const index = maps.findIndex((map) => matches(map, filter));
      if (index < 0) return { deletedCount: 0 };
      maps.splice(index, 1);
      return { deletedCount: 1 };
    },
  };
  const db = {
    query: (sql, params, callback) => callback(null, users.filter((user) =>
      sql.includes('WHERE username') ? user.username === params[0] :
        user.userId === params[0] && user.skillmap_uid === params[1])),
  };
  const app = express();
  app.use(express.json());
  app.use('/skillmaps', createRouter({ db, mongo: () => ({ collection: () => collection }), secret }));
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}/skillmaps`;
  const token = (user) => jwt.sign({ userId: user.userId, skillmapUid: user.skillmap_uid }, secret);
  async function request(path, method = 'GET', user, body) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { ...(user ? { Authorization: `Bearer ${token(user)}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  }
  const graph = {
    name: 'Test', description: '', published: false,
    nodes: [
      { id: 'a', type: 'updaterNode', position: { x: 1, y: 2 }, data: { title: 'A', description: '', category: '', status: 'PENDING', difficulty: 'NORMAL' } },
      { id: 'b', type: 'updaterNode', position: { x: 3, y: 4 }, data: { title: 'B', description: '', category: '', status: 'FINISHED', difficulty: 'EASY' } },
    ],
    edges: [{ id: 'ab', source: 'a', target: 'b' }],
  };
  const created = await request('', 'POST', users[0], graph);
  assert.equal(created.status, 201);
  const id = created.body.id;
  assert.equal((await request(`/users/owner`)).body.roadmaps.length, 0);
  assert.equal((await request(`/${id}`)).status, 404);
  assert.equal((await request(`/${id}`, 'GET', users[1])).status, 404);
  assert.equal((await request(`/${id}`, 'PUT', users[1], { ...graph, revision: 0 })).status, 404);
  assert.equal((await request(`/${id}`, 'DELETE', users[1])).status, 404);
  assert.equal((await request(`/${id}`, 'PUT', users[0], { ...graph, published: true, revision: 0 })).status, 200);
  assert.equal((await request(`/users/owner`)).body.roadmaps.length, 1);
  const publicMap = await request(`/${id}`);
  assert.equal(publicMap.body.isOwner, false);
  assert.equal((await request(`/${id}`, 'GET', users[1])).body.isOwner, false);
  assert.equal((await request(`/${id}`, 'PUT', users[1], { ...graph, revision: 1 })).status, 404);
  assert.equal((await request(`/${id}`, 'DELETE', users[1])).status, 404);
  assert.deepEqual(publicMap.body.nodes, graph.nodes);
  assert.deepEqual(publicMap.body.edges, graph.edges);
  assert.equal((await request(`/${id}`, 'PUT', users[0], { ...graph, edges: [{ id: 'bad', source: 'a', target: 'missing' }], revision: 1 })).status, 400);
  assert.equal((await request(`/${id}`, 'PUT', users[0], { ...graph, revision: 0 })).status, 409);
  assert.equal((await request(`/${id}`, 'PUT', users[0], { ...graph, revision: 1 })).status, 200);
  assert.equal((await request(`/${id}`)).status, 404);
  users[0].skillmap_uid = 'replacement-uid';
  assert.equal((await request(`/${id}`, 'GET', { userId: 1, skillmap_uid: 'owner-uid' })).status, 401);
  assert.equal((await request('', 'GET', users[0])).body.roadmaps.length, 0);
});
