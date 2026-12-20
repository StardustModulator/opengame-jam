// The review screen: an OpenUI component library and the Renderer that shows a review.ts program in a <dialog>.
// Plain createElement instead of JSX lets scripts/check-review.ts load and render this file in node.
import { createContext, createElement as h, useContext, useState, type FunctionComponent, type KeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { createLibrary, defineComponent, Renderer, useTriggerAction } from '@openuidev/react-lang';
import { z } from 'zod/v4';

export type ReviewAction = 'retry' | 'next' | 'close';
const ACTIONS: readonly string[] = ['retry', 'next', 'close'];
const T = 32;

/** Local file URLs, or data URIs in the portable build. */
export interface ReviewArt { emblem: string; credits: string }
const Art = createContext<ReviewArt>({ emblem: '', credits: '' });
/** Lucide shapes, masked in index.html so they take the text colour. Always beside a text label. */
const icon = (name: 'retry' | 'step' | 'back' | 'route') => h('span', { className: `icon icon-${name}`, 'aria-hidden': true });

const Score = defineComponent({
  name: 'Score', description: 'One measured result against the last clear and the gear target.',
  props: z.object({ label: z.string(), now: z.string(), before: z.string(), target: z.string(), met: z.boolean() }),
  component: ({ props: p }) => h('tr', { role: 'row' },
    h('th', { scope: 'row', role: 'rowheader' }, p.label),
    h('td', { role: 'cell', 'data-label': 'This run' }, h('strong', null, p.now)),
    h('td', { role: 'cell', 'data-label': 'Last clear' }, p.before),
    h('td', { role: 'cell', 'data-label': 'Target' }, p.target, h('span', { className: p.met ? 'met' : 'missed' }, p.met ? 'met' : 'missed'))),
});

const Scores = defineComponent({
  name: 'Scores', description: 'Table of Score rows.', props: z.object({ rows: z.array(Score.ref) }),
  component: ({ props, renderNode }) => h('section', { className: 'scores' }, h('h2', null, 'Results'),
    h('table', { role: 'table' },
      h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, ...['Measure', 'This run', 'Last clear', 'Target'].map((t) => h('th', { key: t, scope: 'col', role: 'columnheader' }, t)))),
      h('tbody', { role: 'rowgroup' }, renderNode(props.rows)))),
});

const Pace = defineComponent({
  name: 'Pace', description: 'Where the seconds of the final run went.',
  props: z.object({ moving: z.number(), still: z.number(), iris: z.number(), unrecorded: z.number() }),
  component: ({ props: p }) => {
    const parts = ([['Moving', p.moving, 'moving'], ['Standing still', p.still, 'still'], ['Opening the iris', p.iris, 'iris'], ['Past the 90s recording', p.unrecorded, 'late']] as const).filter(([, v]) => v > 0);
    return h('section', { className: 'run-pace' }, h('h2', null, 'Final run pace'),
      h('div', { className: 'pace', 'aria-hidden': true }, ...parts.map(([name, v, c]) => h('i', { key: name, className: c, style: { flexGrow: v } }))),
      h('ul', { className: 'legend' }, ...parts.map(([name, v, c]) => h('li', { key: name }, h('i', { className: c, 'aria-hidden': true }), `${name} ${v.toFixed(2)}s`))));
  },
});

const pairs = (line: number[]) => line.reduce((s, v, i) => s + (i ? (i % 2 ? ',' : ' ') : '') + v, '');
const Fault = defineComponent({
  name: 'Fault', description: 'One recorded fault: its number in the mission, what caused it, when, and where in room pixels.',
  props: z.object({ n: z.number(), cause: z.string(), when: z.string(), where: z.string(), x: z.number(), y: z.number() }),
  component: ({ props: p }) => h('dl', null, ...([['Cause', p.cause], ['Time', p.when], ['Place', p.where]] as const).map(([name, value]) => h('div', { key: name }, h('dt', null, name), h('dd', null, value)))),
});

/** Where a key moves the selection, or null for a key the inspector leaves to the dialog. The ends do not wrap. */
export function moveFault(at: number, count: number, key: string): number | null {
  const to = key === 'ArrowLeft' ? at - 1 : key === 'ArrowRight' ? at + 1 : key === 'Home' ? 0 : key === 'End' ? count - 1 : null;
  return to === null ? null : Math.max(0, Math.min(count - 1, to));
}

const RouteMap = defineComponent({
  name: 'RouteMap', description: 'The room, the final route as flat x,y polylines, the latest Faults in order, numbered step marks as [step, x, y], and how many faults the mission had in total.',
  props: z.object({ map: z.array(z.string()), route: z.array(z.array(z.number())), faults: z.array(Fault.ref), marks: z.array(z.array(z.number())), total: z.number() }),
  component: function FaultMap({ props: p, renderNode }) {
    const faults = p.faults.map((f) => f.props), n = faults.length;
    // Starts at the latest fault. showReview mounts a new tree each time, so a selection never outlives its review.
    const [at, setAt] = useState(n - 1);
    const selected = n ? faults[at] : undefined;
    const move = (key: string) => { const to = moveFault(at, n, key); if (to !== null) setAt(to); return to !== null; };
    const onKeyDown = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && move(e.key)) e.preventDefault(); };
    // aria-disabled, not disabled: a disabled button would drop the keyboard focus at either end
    const nav = (name: 'previous' | 'next', key: string, end: boolean) => h('button', {
      type: 'button', 'aria-disabled': end, 'aria-keyshortcuts': key, 'data-fault-nav': name, onClick: () => { move(key); },
    }, icon(name === 'next' ? 'step' : 'back'), name === 'next' ? 'Next fault' : 'Previous fault');
    const hidden = p.total - n;
    const walls: ReactNode[] = [];
    let start: [number, number] = [0, 0], exit: [number, number] = [0, 0];
    p.map.forEach((row, y) => {
      for (const m of row.matchAll(/[#<>]+/g)) walls.push(h('rect', { key: `${m.index}:${y}`, x: m.index * T, y: y * T, width: m[0].length * T, height: T }));
      if (row.includes('S')) start = [row.indexOf('S') * T, y * T];
      if (row.includes('E')) exit = [row.indexOf('E') * T, y * T];
    });
    const [W, H] = [(p.map[0]?.length ?? 30) * T, p.map.length * T];
    const below = faults.some((f) => f.y > H - 26) ? 28 : 0; // falls are logged on the bottom edge: leave room for the ring
    const cross = (x: number, y: number) => `M${x - 9} ${y - 9}l18 18M${x + 9} ${y - 9}l-18 18`;
    return h('section', { className: 'map' }, h('h2', null, icon('route'), 'Route and faults'),
      h('svg', { viewBox: `0 0 ${W} ${H + below}`, role: 'img', 'aria-label': `Room plan with your final route${n ? ` and ${n} fault ${n === 1 ? 'position' : 'positions'}` : ''}.${selected ? ` Selected: fault ${selected.n} of ${p.total}. ${selected.cause}. ${selected.where}.` : ''}` },
        h('g', { className: 'walls' }, ...walls),
        h('rect', { className: 'start', x: start[0] + 4, y: start[1] + 4, width: 24, height: 24 }),
        h('rect', { className: 'exit', x: exit[0] + 2, y: exit[1] - 30, width: 28, height: 60 }),
        ...p.route.map((line, i) => h('polyline', { key: `r${i}`, points: pairs(line) })),
        ...faults.filter((f) => f !== selected).map((f) => h('g', { key: `f${f.n}`, className: 'fault' }, h('path', { d: cross(f.x, f.y) }))),
        selected && h('path', { className: 'aim', d: `M${selected.x} 0V${H}M0 ${selected.y}H${W}` }),
        ...p.marks.map(([step, x, y]) => h('g', { key: `m${step}`, className: 'mark', transform: `translate(${Math.max(30, Math.min(W - 30, x))} ${Math.max(30, Math.min(H - 30, y - 56))})` },
          h('circle', { r: 27 }), h('text', { textAnchor: 'middle', dominantBaseline: 'central' }, String(step)))),
        // drawn last, so no other cross or number can cover the selection
        selected && h('g', { className: 'fault selected' }, h('circle', { cx: selected.x, cy: selected.y, r: 24 }), h('path', { d: cross(selected.x, selected.y) }))),
      selected
        ? h('div', { className: 'inspector', role: 'group', 'aria-label': 'Fault inspector', onKeyDown: n > 1 ? onKeyDown : undefined },
          h('div', { className: 'fault-card', role: 'status', 'aria-atomic': true }, h('h3', null, `Fault ${selected.n} of ${p.total}`), renderNode(p.faults[at])),
          n > 1 && h('div', { className: 'fault-nav' }, nav('previous', 'ArrowLeft', at === 0), nav('next', 'ArrowRight', at === n - 1)),
          n > 1 && h('p', { className: 'note keys' }, 'With either button focused: left and right arrows step, Home and End jump to the ends.'),
          hidden > 0 && h('p', { className: 'note' }, `Showing the last ${n} of ${p.total} faults. ${hidden === 1 ? 'Fault 1 is' : `Faults 1 to ${hidden} are`} counted in Results but not shown here.`))
        : h('p', { className: 'empty' }, 'No faults on this mission, so there is nothing to inspect. The line is your clearing run.'),
      h('p', { className: 'note' }, 'Line: your final run. Outlined square: start. Solid block: iris.',
        n ? ' Crosses: faults from earlier attempts, so they can sit away from the line.' : '', p.marks.length ? ' Numbers: the steps under Next attempt.' : ''));
  },
});

const NextStep = defineComponent({
  name: 'NextStep', description: 'One thing to change next time, with the evidence it came from.',
  props: z.object({ rank: z.number(), title: z.string(), evidence: z.string(), action: z.string(), goal: z.string(), onMap: z.boolean() }),
  component: ({ props: p }) => h('li', null,
    h('h3', null, `${p.rank}. ${p.title}`), h('p', null, p.evidence, p.onMap ? ` See ${p.rank} on the map.` : ''),
    h('p', null, p.action), h('p', { className: 'goal' }, `Goal: ${p.goal}`)),
});

const NextSteps = defineComponent({
  name: 'NextSteps', description: 'NextStep items in priority order.', props: z.object({ steps: z.array(NextStep.ref) }),
  component: ({ props, renderNode }) => h('section', { className: 'steps' }, h('h2', null, 'Next attempt'), h('ol', null, renderNode(props.steps))),
});

const Choice = defineComponent({
  name: 'Choice', description: 'A button that leaves the review.',
  props: z.object({ label: z.string(), action: z.enum(['retry', 'next', 'close']), primary: z.boolean() }),
  component: function ChoiceButton({ props: p }) {
    const trigger = useTriggerAction();
    return h('button', { type: 'button', className: p.primary ? 'primary' : undefined, 'data-action': p.action, onClick: () => { void trigger(p.label, undefined, { type: p.action }); } },
      p.action === 'retry' ? icon('retry') : p.action === 'next' ? icon('step') : null, p.label);
  },
});

const Choices = defineComponent({
  name: 'Choices', description: 'Row of Choice buttons.', props: z.object({ buttons: z.array(Choice.ref) }),
  component: ({ props, renderNode }) => h('nav', { 'aria-label': 'After the review' }, renderNode(props.buttons)),
});

function Head({ title, kicker, summary }: { title: string; kicker: string; summary: string }) {
  const { emblem } = useContext(Art);
  return h('header', null, emblem ? h('img', { src: emblem, alt: '', width: 88, height: 88 }) : null,
    h('div', null, h('h1', { id: 'review-title', tabIndex: -1 }, title), h('p', { className: 'kicker' }, kicker), h('p', null, summary)));
}
function Credits() {
  const { credits } = useContext(Art);
  // browsers refuse to open a data: URI in a tab, so the portable file downloads its credits instead
  const portable = credits.startsWith('data:');
  return h('footer', { className: 'credits' }, h('p', null,
    'Mission Data Symbol by FreeGameAssets (CC0). Interface icons by Lucide (ISC). Dune Rise by Fontswan (OFL 1.1). Roboto (Apache 2.0). ',
    credits ? h('a', { href: credits, target: '_blank', rel: 'noopener', download: portable ? 'TEACH-MODE-credits.txt' : undefined }, portable ? 'Save the artwork credits' : 'Read the artwork credits') : null));
}

const Review = defineComponent({
  name: 'Review', description: 'Root. Coaching report for one finished mission.',
  props: z.object({ title: z.string(), kicker: z.string(), summary: z.string(), sections: z.array(z.union([NextSteps.ref, Scores.ref, Pace.ref, RouteMap.ref, Choices.ref])) }),
  component: ({ props: p, renderNode }) => h('article', null, h(Head, { title: p.title, kicker: p.kicker, summary: p.summary }), renderNode(p.sections), h(Credits)),
});

export const library = createLibrary({
  root: 'Review',
  components: [Review, NextSteps, NextStep, Scores, Score, Pace, RouteMap, Fault, Choices, Choice],
});

export interface ReviewView { program: string; text: string[]; art: ReviewArt; onAction: (action: ReviewAction) => void }
// createElement cannot infer Renderer's library generic, so name the few props used here.
const OpenUI = Renderer as unknown as FunctionComponent<{ response: string; library: unknown; onAction: (e: { type: string }) => void; onError: (errors: unknown[]) => void }>;

export function ReviewSurface({ program, text, art, onAction }: ReviewView) {
  const [failed, setFailed] = useState(false);
  // only the three known actions ever reach the game
  const act = (type: string) => { if (ACTIONS.includes(type)) onAction(type as ReviewAction); };
  if (failed) return h(Art.Provider, { value: art }, h('article', { 'data-fallback': true }, h(Head, { title: 'Run review', kicker: 'Text version', summary: text[0] ?? '' }),
    h('section', null, ...text.slice(1).map((t) => h('p', { key: t }, t))),
    h('nav', { 'aria-label': 'After the review' },
      h('button', { type: 'button', className: 'primary', onClick: () => act('retry') }, 'Try again'),
      h('button', { type: 'button', onClick: () => act('close') }, 'Close review')), h(Credits)));
  return h(Art.Provider, { value: art }, h(OpenUI, { response: program, library, onAction: (e) => act(e.type), onError: (errors) => { if (errors.length) setFailed(true); } }));
}

let root: Root | undefined, serial = 0;
/** Renders before returning, so the caller can open the dialog with its content and focus target in place. */
export function showReview(dialog: HTMLDialogElement, view: ReviewView) {
  const r = root ??= createRoot(dialog);
  flushSync(() => r.render(h(ReviewSurface, { key: ++serial, ...view })));
  dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector<HTMLElement>('#review-title')?.focus({ preventScroll: true });
}
