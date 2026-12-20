// The review screen: an OpenUI component library and the Renderer that shows a review.ts program in a <dialog>.
// Plain createElement instead of JSX lets scripts/check-review.ts load and render this file in node.
import { createElement as h, useState, type FunctionComponent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { createLibrary, defineComponent, Renderer, useTriggerAction } from '@openuidev/react-lang';
import { z } from 'zod/v4';

export type ReviewAction = 'retry' | 'next' | 'close';
const ACTIONS: readonly string[] = ['retry', 'next', 'close'];
const T = 32;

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
  component: ({ props, renderNode }) => h('section', null, h('h2', null, 'Results'),
    h('table', { role: 'table' },
      h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, ...['Measure', 'This run', 'Last clear', 'Target'].map((t) => h('th', { key: t, scope: 'col', role: 'columnheader' }, t)))),
      h('tbody', { role: 'rowgroup' }, renderNode(props.rows)))),
});

const Pace = defineComponent({
  name: 'Pace', description: 'Where the seconds of the final run went.',
  props: z.object({ moving: z.number(), still: z.number(), iris: z.number(), unrecorded: z.number() }),
  component: ({ props: p }) => {
    const parts = ([['Moving', p.moving, 'moving'], ['Standing still', p.still, 'still'], ['Opening the iris', p.iris, 'iris'], ['Past the 90s recording', p.unrecorded, 'late']] as const).filter(([, v]) => v > 0);
    return h('section', null, h('h2', null, 'Final run pace'),
      h('div', { className: 'pace', 'aria-hidden': true }, ...parts.map(([name, v, c]) => h('i', { key: name, className: c, style: { flexGrow: v } }))),
      h('ul', { className: 'legend' }, ...parts.map(([name, v, c]) => h('li', { key: name }, h('i', { className: c, 'aria-hidden': true }), `${name} ${v.toFixed(2)}s`))));
  },
});

const pairs = (line: number[]) => line.reduce((s, v, i) => s + (i ? (i % 2 ? ',' : ' ') : '') + v, '');
const RouteMap = defineComponent({
  name: 'RouteMap', description: 'The room, the final route as flat x,y polylines, all faults, and numbered step marks as [step, x, y].',
  props: z.object({ map: z.array(z.string()), route: z.array(z.array(z.number())), faults: z.array(z.array(z.number())), marks: z.array(z.array(z.number())) }),
  component: ({ props: p }) => {
    const walls: ReactNode[] = [];
    let start: [number, number] = [0, 0], exit: [number, number] = [0, 0];
    p.map.forEach((row, y) => {
      for (const m of row.matchAll(/[#<>]+/g)) walls.push(h('rect', { key: `${m.index}:${y}`, x: m.index * T, y: y * T, width: m[0].length * T, height: T }));
      if (row.includes('S')) start = [row.indexOf('S') * T, y * T];
      if (row.includes('E')) exit = [row.indexOf('E') * T, y * T];
    });
    const [W, H] = [(p.map[0]?.length ?? 30) * T, p.map.length * T];
    const n = p.faults.length;
    return h('section', null, h('h2', null, 'Route map'),
      h('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Room plan with your final route${n ? ` and ${n} fault ${n === 1 ? 'position' : 'positions'}` : ''}.` },
        h('g', { className: 'walls' }, ...walls),
        h('rect', { className: 'start', x: start[0] + 4, y: start[1] + 4, width: 24, height: 24 }),
        h('rect', { className: 'exit', x: exit[0] + 2, y: exit[1] - 30, width: 28, height: 60 }),
        ...p.route.map((line, i) => h('polyline', { key: `r${i}`, points: pairs(line) })),
        ...p.faults.map(([x, y], i) => h('path', { key: `f${i}`, className: 'fault', d: `M${x - 9} ${y - 9}l18 18M${x + 9} ${y - 9}l-18 18` })),
        ...p.marks.map(([step, x, y]) => h('g', { key: `m${step}`, className: 'mark', transform: `translate(${Math.max(30, Math.min(W - 30, x))} ${Math.max(30, Math.min(H - 30, y - 44))})` },
          h('circle', { r: 27 }), h('text', { textAnchor: 'middle', dominantBaseline: 'central' }, String(step))))),
      h('p', null, 'Line: your final run. Outlined square: start. Solid block: iris.',
        n ? ' Crosses: your faults on this mission.' : '', p.marks.length ? ' Numbers: the steps above.' : ''));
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
  component: ({ props, renderNode }) => h('section', null, h('h2', null, 'Next attempt'), h('ol', null, renderNode(props.steps))),
});

const Choice = defineComponent({
  name: 'Choice', description: 'A button that leaves the review.',
  props: z.object({ label: z.string(), action: z.enum(['retry', 'next', 'close']), primary: z.boolean() }),
  component: function ChoiceButton({ props: p }) {
    const trigger = useTriggerAction();
    return h('button', { type: 'button', className: p.primary ? 'primary' : undefined, 'data-action': p.action, onClick: () => { void trigger(p.label, undefined, { type: p.action }); } }, p.label);
  },
});

const Choices = defineComponent({
  name: 'Choices', description: 'Row of Choice buttons.', props: z.object({ buttons: z.array(Choice.ref) }),
  component: ({ props, renderNode }) => h('nav', { 'aria-label': 'After the review' }, renderNode(props.buttons)),
});

const head = (title: string, kicker: string, summary: string) => h('header', null,
  h('p', null, kicker), h('h1', { id: 'review-title', tabIndex: -1 }, title), h('p', null, summary));

const Review = defineComponent({
  name: 'Review', description: 'Root. Coaching report for one finished mission.',
  props: z.object({ title: z.string(), kicker: z.string(), summary: z.string(), sections: z.array(z.union([NextSteps.ref, Scores.ref, Pace.ref, RouteMap.ref, Choices.ref])) }),
  component: ({ props: p, renderNode }) => h('article', null, head(p.title, p.kicker, p.summary), renderNode(p.sections)),
});

export const library = createLibrary({
  root: 'Review',
  components: [Review, NextSteps, NextStep, Scores, Score, Pace, RouteMap, Choices, Choice],
});

export interface ReviewView { program: string; text: string[]; onAction: (action: ReviewAction) => void }
// createElement cannot infer Renderer's library generic, so name the few props used here.
const OpenUI = Renderer as unknown as FunctionComponent<{ response: string; library: unknown; onAction: (e: { type: string }) => void; onError: (errors: unknown[]) => void }>;

export function ReviewSurface({ program, text, onAction }: ReviewView) {
  const [failed, setFailed] = useState(false);
  // only the three known actions ever reach the game
  const act = (type: string) => { if (ACTIONS.includes(type)) onAction(type as ReviewAction); };
  if (failed) return h('article', { 'data-fallback': true }, head('Run review', 'Text version', text[0] ?? ''),
    h('section', null, ...text.slice(1).map((t) => h('p', { key: t }, t))),
    h('nav', { 'aria-label': 'After the review' },
      h('button', { type: 'button', className: 'primary', onClick: () => act('retry') }, 'Try again'),
      h('button', { type: 'button', onClick: () => act('close') }, 'Close review')));
  return h(OpenUI, { response: program, library, onAction: (e) => act(e.type), onError: (errors) => { if (errors.length) setFailed(true); } });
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
