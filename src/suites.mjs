import {readFileSync} from 'node:fs';
import {cases} from './cases.mjs';
const loadCases=name=>JSON.parse(readFileSync(new URL('../tests/'+name+'.json',import.meta.url),'utf8'));
const replay=loadCases('blind');
const fresh=loadCases('formats-holdout');
export const datasets={
  development:cases,
  replay,
  formats:fresh.filter(c=>c.group!=='extension'),
  extension:fresh.filter(c=>c.group==='extension')
};
export const suiteNames={
  development:'Development',
  replay:'Prior holdout',
  formats:'New format audit',
  extension:'Beyond grammar'
};
export const catalogItems=Object.entries(datasets).flatMap(([suite,items])=>items.map(c=>({...c,suite})));
if(new Set(catalogItems.map(c=>c.id)).size!==catalogItems.length ||
    catalogItems.some(c=>!/^[A-Za-z0-9-]+$/.test(c.id)))
  throw new Error('Suite case IDs must be distinct ASCII tokens.');
