const fs = require("fs");
const path = require("path");

const channelPath = path.join(
  __dirname,
  "..",
  "node_modules",
  "node-routeros",
  "dist",
  "Channel.js"
);

if (!fs.existsSync(channelPath)) {
  process.exit(0);
}

const source = fs.readFileSync(channelPath, "utf8");

if (source.includes("case '!empty':")) {
  process.exit(0);
}

const patched = source.replace(
  "            case '!done':\n                if (!this.trapped)\n                    this.emit('done', this.data);\n                this.close();\n                break;",
  "            case '!done':\n                if (!this.trapped)\n                    this.emit('done', this.data);\n                this.close();\n                break;\n            case '!empty':\n                break;"
);

fs.writeFileSync(channelPath, patched);
