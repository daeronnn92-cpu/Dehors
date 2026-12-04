// Metro doit aussi surveiller ../core (le cœur du jeu partagé), sans ses propres outils de test.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const core = path.resolve(__dirname, "../core");
config.watchFolders = [...(config.watchFolders || []), core];
config.resolver.blockList = [...[].concat(config.resolver.blockList || []), new RegExp(path.join(core, "node_modules").replace(/[/\\]/g, "[/\\\\]") + ".*")];
module.exports = config;
