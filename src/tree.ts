// The branch tree of the menus: what there is, what it opens, and how far you are. It grows from left to right, one column for each step.
// Used for add-ons, equipment, weapons and building levels, and for anything else that opens step by step.

/** have: you own it. now: being made. ready: you can take it now. open: nothing in the way but materials or points. shut: something else comes first. */
export type NodeState = 'have' | 'now' | 'ready' | 'open' | 'shut';
/**
 * needs: the id of the node it grows out of. col: which column it stands in, from 0, when that is not simply one further than its parent.
 * note: a few words on how it stands. icon: the name of a symbol in style.css. share: 0 to 1, how far along. rank: steps taken and steps there are, for one thing that can be raised several times.
 */
export type TreeNode = { id: string; name: string; note: string; state: NodeState; needs?: string; col?: number; icon?: string; share?: number; rank?: [number, number] };
export type Spot = { node: TreeNode; col: number; row: number; from: Spot | null };

/** Where everything stands. The first branch stays on the line of its parent, each further one gets a line of its own below. Something that grows out of nothing but has a column goes on the last line, if there is room. */
export function layOut(nodes: TreeNode[]): { spots: Spot[]; cols: number; rows: number } {
  const ids = new Set(nodes.map(n => n.id)), spots: Spot[] = [], full = new Map<number, number>(); // full: the last column taken on each line
  let rows = 0;
  const place = (node: TreeNode, from: Spot | null, first: boolean) => {
    const col = Math.max(node.col ?? 0, from ? from.col + 1 : 0), line = first && from ? from.row : !from && node.col && rows ? rows - 1 : rows, row = (full.get(line) ?? -1) < col ? line : rows;
    if (row === rows) rows++;
    full.set(row, col);
    const spot = { node, col, row, from };
    spots.push(spot);
    nodes.filter(n => n.needs === node.id).forEach((n, i) => place(n, spot, i === 0));
  };
  for (const n of nodes) if (!n.needs || !ids.has(n.needs)) place(n, null, false);
  return { spots, cols: Math.max(1, ...spots.map(s => s.col + 1)), rows };
}

/** How much of its column a tile fills. The rest is for the lines. */
const TILE = 0.86;
/** The tree as HTML. A tap on a node arrives as see:<id>, like any line of a list. seen: the chosen node. heads: names over the columns, with how many of them are reached. */
export function tree(nodes: TreeNode[], seen: string | null, heads?: { names: string[]; reached: number }): string {
  const { spots, rows, ...laid } = layOut(nodes), cols = Math.max(laid.cols, heads?.names.length ?? 0), y = (s: Spot) => s.row + 0.5;
  // The lines: bright ones on top, where the way is open.
  const lines = spots.filter(s => s.from).sort((a, b) => +(a.from!.node.state === 'have') - +(b.from!.node.state === 'have')).map(s => {
    const out = s.from!, turn = out.col + 1 - (1 - TILE) / 2;
    return `<path class="${out.node.state === 'have' ? 'lit' : ''}" d="M${out.col + TILE / 2} ${y(out)}H${turn.toFixed(3)}V${y(s)}H${s.col + 0.1}"/>`;
  }).join('');
  const tile = ({ node: n, col, row }: Spot) => `<button class="node ${n.state}" data-id="see:${n.id}" aria-pressed="${n.id === seen}" style="grid-area:${row + 1}/${col + 1}${n.share === undefined ? '' : `;--share:${n.share.toFixed(3)}`}">`
    + (n.icon ? `<i data-is="${n.icon}"></i>` : '') + `<span><b>${n.name}</b><small>${n.note}</small>${n.rank ? `<em role="img" aria-label="${n.rank[0]} of ${n.rank[1]}">${Array.from({ length: n.rank[1] }, (_, i) => `<i class="${i < n.rank![0] ? 'on' : ''}"></i>`).join('')}</em>` : ''}</span></button>`;
  return `<div class="tree" style="--cols:${cols};--rows:${rows};--tile:${TILE}"><div>`
    + (heads ? `<div class="heads">${heads.names.map((name, i) => `<span class="${i < heads.reached ? 'on' : ''}">${name}</span>`).join('')}</div>` : '')
    + `<div class="limbs"><svg viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${spots.map(tile).join('')}</div></div></div>`;
}
