import auroraCss from './aurora.css?raw'
import auroraConfig from './aurora.json5?raw'
import midnightCss from './midnight.css?raw'
import midnightConfig from './midnight.json5?raw'
import brutalistCss from './brutalist.css?raw'
import brutalistConfig from './brutalist.json5?raw'
import editorialCss from './editorial.css?raw'
import editorialConfig from './editorial.json5?raw'

export const presets = [
  { id: 'aurora', name: 'Aurora', dots: ['#7c3aed', '#db2777', '#f59e0b'], css: auroraCss, config: auroraConfig },
  { id: 'midnight', name: 'Midnight', dots: ['#070b1f', '#4f7dff', '#3ef2b5'], css: midnightCss, config: midnightConfig },
  { id: 'brutalist', name: 'Brutalist', dots: ['#0b0b0b', '#f2efe6', '#ff4f00'], css: brutalistCss, config: brutalistConfig },
  { id: 'editorial', name: 'Editorial', dots: ['#f7f1e3', '#231f1a', '#a4161a'], css: editorialCss, config: editorialConfig },
]
