module.exports = function (api) {
  api.cache(true);

  const presets = [];
  const plugins = [];
  if (process.env["NODE_ENV"] === "development") {
    plugins.push("transform-remove-console");
  }

  return {
    presets,
    plugins,
  };
};
