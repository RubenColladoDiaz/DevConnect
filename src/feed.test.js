const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getFeedPosts } = require('./feed');

function collectionFor(posts) {
  return {
    find({ username }) {
      let result = posts.filter((post) => post.username === username);
      return {
        sort() {
          result.sort((a, b) => b.createdAt - a.createdAt);
          return this;
        },
        limit(count) {
          result = result.slice(0, count);
          return this;
        },
        async toArray() {
          return result;
        },
      };
    },
    aggregate(pipeline) {
      let result = posts.filter((post) => pipeline[0].$match.username.$in.includes(post.username));
      for (const stage of pipeline.slice(1)) {
        if (stage.$sort) result.sort((a, b) => b.createdAt - a.createdAt);
        if (stage.$limit) result = result.slice(0, stage.$limit);
        if (stage.$sample) result = result.slice(0, stage.$sample.size);
      }
      return {
        async toArray() {
          return result;
        },
      };
    },
  };
}

test('excludes missing authors before sampling and preserves registered authors', async () => {
  const posts = [
    ...Array.from({ length: 25 }, (_, i) => ({ username: 'deleted', createdAt: i })),
    ...Array.from({ length: 25 }, (_, i) => ({ username: 'other', createdAt: i })),
    { username: 'me', createdAt: 30 },
    { username: 'followed', createdAt: 10 },
  ];
  const result = await getFeedPosts(
    collectionFor(posts),
    'me',
    ['me', 'followed', 'other'],
    ['followed', 'deleted'],
  );

  assert.equal(result.length, 20);
  assert.equal(result[0].username, 'me');
  assert.equal(result[1].username, 'followed');
  assert.ok(result.slice(2).every((post) => post.username === 'other'));
});

test('returns no posts for missing authors for guests or stale sessions', async () => {
  const posts = [{ username: 'deleted', createdAt: 1 }];
  const collection = collectionFor(posts);

  assert.deepEqual(await getFeedPosts(collection, null, [], []), []);
  assert.deepEqual(await getFeedPosts(collection, 'deleted', ['other'], []), []);
});
