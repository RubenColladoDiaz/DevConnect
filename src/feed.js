async function getFeedPosts(collection, username, registeredUsernames, followedUsernames) {
  const maxPosts = 20;
  const maxFollowedPosts = 10;
  let posts = [];

  if (username && registeredUsernames.includes(username)) {
    posts = await collection.find({ username }).sort({ createdAt: -1 }).limit(maxPosts).toArray();
  }

  const followed = followedUsernames.filter(
    (followedUsername) =>
      followedUsername !== username && registeredUsernames.includes(followedUsername),
  );
  const followedPostSlots = Math.min(maxFollowedPosts, maxPosts - posts.length);
  if (followedPostSlots > 0 && followed.length > 0) {
    const followedPosts = await collection
      .aggregate([
        { $match: { username: { $in: followed } } },
        { $sort: { createdAt: -1 } },
        { $limit: followedPostSlots },
      ])
      .toArray();
    posts = posts.concat(followedPosts);
  }

  const remainingSlots = maxPosts - posts.length;
  if (remainingSlots > 0) {
    const excludedUsernames = new Set([...followed, username]);
    const eligibleUsernames = registeredUsernames.filter(
      (registeredUsername) => !excludedUsernames.has(registeredUsername),
    );
    if (eligibleUsernames.length > 0) {
      const randomPosts = await collection
        .aggregate([
          { $match: { username: { $in: eligibleUsernames } } },
          { $sample: { size: remainingSlots } },
        ])
        .toArray();
      posts = posts.concat(randomPosts);
    }
  }

  return posts;
}

module.exports = { getFeedPosts };
