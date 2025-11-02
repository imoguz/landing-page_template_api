function extractImageUrls(data) {
  const urls = [];
  if (!data || typeof data !== "object") return urls;

  const traverse = (obj) => {
    for (const key in obj) {
      const val = obj[key];
      if (!val) continue;
      if (typeof val === "object") {
        if (val.url && typeof val.url === "string") {
          urls.push(val.url);
        } else {
          traverse(val);
        }
      }
    }
  };

  traverse(data);
  return urls;
}

module.exports = { extractImageUrls };
