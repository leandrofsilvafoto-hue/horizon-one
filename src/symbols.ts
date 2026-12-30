// A small drawing for every material, in three shades of its own colour. The shades are set in style.css, the colours in look.ts.
import type { ItemKind } from './data.ts';
import { LOOK } from './look.ts';

/** l: lit side, m: middle, d: dark side, w: a glint, s: a line, v: a vein of bare copper. All drawn 24 by 24, with the light from the upper left. */
const p = (shade: 'l' | 'm' | 'd' | 'w' | 's', d: string) => `<path class="${shade}" d="${d}"/>`;

const DRAWN: Record<ItemKind, string> = {
  // A broken lump of ore with veins
  iron: p('m', 'M3 14.5 6 7l6.5-4L19 6l2.5 7.5L17 20.5 7.5 21z') + p('l', 'M6 7l6.5-4L14 9l-6 3.5z') + p('d', 'M14 9l7.5 4.5L17 20.5 12.5 16z') + p('d', 'M3 14.5 8 12.5l4.5 3.5-5 5z') + p('w', 'M9 7.6l2.2-1.3.4 1.6-2 1.1zM16.6 14.2l1.6.9-.9 1.5-1.4-1z'),
  // Three quartz points
  silica: p('d', 'M3 21 4 13l2.5-3L9 12.6V21z') + p('m', 'M4 13l2.5-3L6.4 21H3z') + p('m', 'M8 21V6.5L11.6 2 15 6.5V21z') + p('l', 'M8 6.5 11.6 2v19H8z') + p('d', 'M15 21l1-9.5L18.8 9l2.2 3.4V21z') + p('m', 'M16 11.5 18.8 9l-.6 12H15z') + p('w', 'M9.2 8.2h1v7h-1z'),
  ice: '<g class="s">' + [0, 60, 120, 180, 240, 300].map(a => `<path transform="rotate(${a} 12 12)" d="M12 12V2.2M12 5.4 9.4 3.2M12 5.4l2.6-2.2M12 8.8 9.7 7M12 8.8 14.3 7"/>`).join('') + '</g>',
  // A pointed crystal, sharp at both ends
  titan: p('l', 'M12 1.5 4.5 11.5 10 13.5z') + p('m', 'M12 1.5l7.5 10L10 13.5z') + p('d', 'M4.5 11.5 10 13.5 12 22.5z') + p('d', 'M19.5 11.5 10 13.5l2 9z') + p('w', 'M10.4 6l-3.2 4.6 1.3.5z'),
  // Green ore with bare copper running through it
  copper: p('m', 'M2 15.5 4.5 9l5-1.500L12 4l6 .5 1.500 5L22.500 14l-2.500 6H5z') + p('l', 'M4.500 9l5-1.500L12 4l6 .5-2.500 5.500-6 2z') + p('d', 'M15.500 10l4-.5 3 4.500-2.500 6h-7l-.5-4z') + '<path class="v" d="M3 13.500l5-1 3.500 3.500 4-3 5.500 1.200-.6 2-4.600-1-4.600 3.400-4.200-4-4.600.9z"/>',
  // Long flat blades
  lithium: p('d', 'M3 17.500 13 5l3.500.5L7.500 21 4 20.500z') + p('l', 'M7.500 17 16.500 2l3 1.500L12 20z') + p('m', 'M12 20l7.500-16.500L21 6l-5.500 15.500-4 .5z') + p('w', 'M11 13.400l4.300-7.200.9.500-4.200 7.200z'),
  ironBar: p('l', 'M8.500 4h7l1.500 3H7z') + p('m', 'M7 7h10l1 4.500H6z') + p('l', 'M3.500 13H10l1.200 2.500H2.300z') + p('m', 'M2.300 15.500h8.900l.8 4.500H1.500z') + p('l', 'M14 13h6.500l1.200 2.500h-8.900z') + p('d', 'M12.800 15.500h8.900l.8 4.500H12.500z'),
  // A pane catching the light
  glass: p('d', 'M4 5.500 17 2.500v16L4 21.500z') + p('m', 'M7 6.500 20 3.500v16L7 22.500z') + p('l', 'M9 13.500 16.500 6.200l1.800-.4L9 15.200zM9 18l9.300-9.200v3.500L11.500 19.600 9 20.200z') + p('s', 'M7 6.500 20 3.500v16L7 22.500z'),
  // A coil with a loose end
  cable: '<g class="s c"><ellipse cx="12" cy="8" rx="8" ry="3.700"/><path d="M4 8v3.300c0 2 3.600 3.700 8 3.700s8-1.700 8-3.700V8"/><path d="M4 11.500v3.300c0 2 3.600 3.700 8 3.700s8-1.700 8-3.700v-3.300"/><path d="M12 18.500c2 2.500 5 3 8.500 2.200"/></g>',
  // Plates in a stack
  titanBar: p('d', 'M2 16l10-4.500L22 16l-10 5z') + p('m', 'M2 12l10-4.500L22 12l-10 5z') + p('l', 'M2 8l10-4.500L22 8l-10 5z') + p('w', 'M6.500 8 12 5.500l1.500.7L8 8.700z'),
  circuit: '<path class="s" d="M8.500 2v4M12 2v4M15.500 2v4M8.500 18v4M12 18v4M15.500 18v4M2 8.500h4M2 12h4M2 15.500h4M18 8.500h4M18 12h4M18 15.500h4"/>' + p('d', 'M5 5h14v14H5z') + p('l', 'M9 9h6v6H9z') + '<path class="s" d="M5 5h14v14H5z"/>',
  powerCell: p('l', 'M9 1.500h6V4H9z') + p('d', 'M6 4h12v18H6z') + p('m', 'M6 4h3v18H6z') + p('l', 'M13.500 6.500 8.800 14h3l-1.200 5.500L15.500 12h-3.200z'),
  water: p('m', 'M12 1.800c3.500 4.600 7 8.400 7 12.700a7 7 0 0 1-14 0c0-4.300 3.500-8.100 7-12.700z') + p('d', 'M12 1.800c3.500 4.600 7 8.400 7 12.700a7 7 0 0 1-7 7c3-2.500 4-5.500 3.500-9.500C15.200 8.800 13.600 5.200 12 1.800z') + p('w', 'M7.300 14.200h1.500c0 1.900 1 3.200 2.600 3.900l-.6 1.300c-2.200-.8-3.500-2.700-3.500-5.200z'),
  organics: p('m', 'M11.500 13C5 13.500 2.500 9.500 2.500 4.500 8.500 4 12 7 11.500 13z') + p('l', 'M12.500 10.500c-.5-5 2.500-8 9-8 .3 5.500-2.700 9-9 8z') + '<path class="s" d="M12 22V12.500M12 13 6 7.500M12.500 10.500 18 5.500"/>',
  meals: p('m', 'M2.500 12h19c0 4-2.300 7-5.500 8.300V22H8v-1.700C4.800 19 2.500 16 2.500 12z') + p('d', 'M16 12h5.500c0 4-2.300 7-5.500 8.300V22h-3c2.300-3 3.200-6 3-10z') + p('l', 'M2.500 12h19l-.2 1.800H2.700z') + '<path class="s" d="M8.500 9c-1.200-1.500 1.200-3 0-4.700M12.500 9c-1.200-1.500 1.200-3 0-4.700M16.500 9c-1.200-1.500 1.200-3 0-4.700"/>',
};

export const symbol = (k: ItemKind) => `<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" style="--mineral:${LOOK.mineral[k]};--vein:${LOOK.mineral.cable}">${DRAWN[k]}</svg>`;
