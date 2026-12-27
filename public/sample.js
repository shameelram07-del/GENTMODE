import { TYPES } from './engine.js';

const RAW = [
  ['White oxford shirt', 'shirt', '#f4f4f0'], ['Pale blue shirt', 'shirt', '#a9c3de'],
  ['Striped shirt', 'shirt', '#d5dde8', { pattern: 'striped' }], ['Navy polo', 'polo', '#24304d'],
  ['White tee', 'tee', '#f2f2ee'], ['Black tee', 'tee', '#1b1b1d'], ['Rust tee', 'tee', '#a8472b'], ['Olive tee', 'tee', '#66703f'],
  ['Grey training top', 'training top', '#8b9097'], ['Black training top', 'training top', '#1c1d20'], ['Blue training top', 'training top', '#2f6fc4'],
  ['Charcoal merino knit', 'knit', '#45484f'], ['Burgundy knit', 'knit', '#6d2434', { modes: ['casual', 'office'] }], ['Grey hoodie', 'hoodie', '#9a9da2'],
  ['Navy blazer', 'blazer', '#1f2a44'], ['Camel overcoat', 'coat', '#b8925f'], ['Denim jacket', 'jacket', '#4a6489'],
  ['Black rain jacket', 'rain jacket', '#22252b', { waterproof: true }],
  ['Grey wool trousers', 'trousers', '#6e727a'], ['Navy trousers', 'trousers', '#232d47'], ['Stone chinos', 'chinos', '#cbbb9d'],
  ['Dark jeans', 'jeans', '#2c3a57'], ['Black jeans', 'jeans', '#202124'], ['Navy shorts', 'shorts', '#2a3556'],
  ['Black gym shorts', 'gym shorts', '#1d1e21'], ['Grey joggers', 'joggers', '#7d8188'],
  ['Brown derbies', 'dress shoes', '#5d3a24'], ['Black boots', 'boots', '#1f1d1c', { waterproof: true }],
  ['White sneakers', 'sneakers', '#f0f0ec'], ['Running trainers', 'trainers', '#3a4b5f'],
  ['Brown belt', 'belt', '#5b3a26'], ['Steel watch', 'watch', '#a7adb5'], ['Grey scarf', 'scarf', '#777c85'], ['Navy cap', 'cap', '#25304b'],
];

export const sampleWardrobe = () => RAW.map(([name, type, color, extra = {}], n) => ({
  id: `sample-${String(n).padStart(2, '0')}`, name, type, color, category: TYPES[type][0], warmth: TYPES[type][1],
  modes: [...TYPES[type][2]], pattern: 'plain', waterproof: false, inWash: false, lastWorn: null, wears: 0, image: null, sample: true, ...extra,
}));
