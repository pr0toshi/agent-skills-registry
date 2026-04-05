# Agent Skills Registry

Static skills directory for agents. The goal is to feel like a mix of npm, a wiki, and an Obsidian vault:

- humans get a browsable catalog of ecosystems, standards, skills, and subskills
- agents get a simple JSON API they can fetch without a backend
- every entry carries the same core fields: `context`, `parent`, `more`, `skills`, `sub`, and `tags`

## Taxonomy

The default hierarchy is:

`ecosystem -> standard -> skill -> subskill`

Examples seeded in this prototype:

- `ethereum -> x402 -> scp-agent -> scp-light`
- `ethereum -> contract-ops -> deploy-contracts -> base-deploy`
- `developer-tools -> github-apps -> repo-automation -> create-gh-repo`

## API

These files are meant to be fetched directly by agents:

- `./api/registry.json`
- `./api/schema.json`

Example:

```js
const data = await fetch("./api/registry.json").then((res) => res.json());
const scpAgent = data.entries.find((entry) => entry.id === "scp-agent");
console.log(scpAgent.context);
console.log(scpAgent.skills);
```

## Local Preview

From this directory:

```bash
python3 -m http.server 4173
```

Then open `http://127.0.0.1:4173/`.

## Publishing

This repo is designed for GitHub Pages:

1. Push the folder as its own GitHub repository.
2. Enable Pages from the default branch root.
3. The site and raw JSON API will both be live from the same static host.

## Editing

When you add a new entry, keep these fields present:

- `context`
- `parent`
- `more`
- `skills`
- `sub`
- `tags`

The site will infer relationships and render the graph/tree from those fields.

