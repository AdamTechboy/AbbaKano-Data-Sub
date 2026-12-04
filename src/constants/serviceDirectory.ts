import { UtilityBiller } from '@/types/records';

/**
 * Static service directory — real-world provider catalogs used as UI copy and
 * offline fallbacks. These are NOT mock user data: they describe genuine
 * Nigerian billers. Prices shown here are display-only placeholders; the
 * authoritative purchase price is always computed server-side.
 */

export const ELECTRICITY_DISCOS: UtilityBiller[] = [
  { id: 'ekedc', category: 'ELECTRICITY', name: 'Eko Electricity (EKEDC)', code: 'EKEDC', brandColor: '#8f2d56' },
  { id: 'ikedc', category: 'ELECTRICITY', name: 'Ikeja Electric (IKEDC)', code: 'IKEDC', brandColor: '#b23a48' },
  { id: 'aedc', category: 'ELECTRICITY', name: 'Abuja Electricity (AEDC)', code: 'AEDC', brandColor: '#0f4c5c' },
  { id: 'ibedc', category: 'ELECTRICITY', name: 'Ibadan Electricity (IBEDC)', code: 'IBEDC', brandColor: '#5f0f40' },
  { id: 'eedc', category: 'ELECTRICITY', name: 'Enugu Electricity (EEDC)', code: 'EEDC', brandColor: '#1d3557' },
  { id: 'phed', category: 'ELECTRICITY', name: 'Port Harcourt Electricity (PHED)', code: 'PHED', brandColor: '#22577a' },
  { id: 'kedco', category: 'ELECTRICITY', name: 'Kano Electricity (KEDCO)', code: 'KEDCO', brandColor: '#386641' },
  { id: 'jed', category: 'ELECTRICITY', name: 'Jos Electricity (JED)', code: 'JED', brandColor: '#6a4c93' },
  { id: 'kaedco', category: 'ELECTRICITY', name: 'Kaduna Electric (KAEDCO)', code: 'KAEDCO', brandColor: '#9a031e' },
  { id: 'bedc', category: 'ELECTRICITY', name: 'Benin Electricity (BEDC)', code: 'BEDC', brandColor: '#5c0029' },
];

export const CABLE_PROVIDERS: UtilityBiller[] = [
  {
    id: 'dstv',
    category: 'CABLE_TV',
    name: 'DStv',
    code: 'DSTV',
    brandColor: '#0b4ea2',
    packages: [
      { id: 'DSTV-PADI', name: 'DStv Padi', price: 4400 },
      { id: 'DSTV-YANGA', name: 'DStv Yanga', price: 3600 },
      { id: 'DSTV-CONFAM', name: 'DStv Confam', price: 6000 },
      { id: 'DSTV-COMPACT', name: 'DStv Compact', price: 10500 },
    ],
  },
  {
    id: 'gotv',
    category: 'CABLE_TV',
    name: 'GOtv',
    code: 'GOTV',
    brandColor: '#e26101',
    packages: [
      { id: 'GOTV-SMALLIE', name: 'GOtv Smallie', price: 1300 },
      { id: 'GOTV-JINJA', name: 'GOtv Jinja', price: 3900 },
      { id: 'GOTV-MAX', name: 'GOtv Max', price: 6000 },
    ],
  },
  {
    id: 'startimes',
    category: 'CABLE_TV',
    name: 'Startimes',
    code: 'STARTIMES',
    brandColor: '#c1121f',
    packages: [
      { id: 'STARTIMES-NOVA', name: 'Startimes Nova', price: 1300 },
      { id: 'STARTIMES-BASIC', name: 'Startimes Basic', price: 2250 },
      { id: 'STARTIMES-SMART', name: 'Startimes Smart', price: 5500 },
    ],
  },
];

export const EDUCATION_BODIES: UtilityBiller[] = [
  { id: 'waec', category: 'EDUCATION', name: 'WAEC Result Checker', code: 'WAEC', brandColor: '#00743f' },
  { id: 'neco', category: 'EDUCATION', name: 'NECO Result Checker', code: 'NECO', brandColor: '#035e7b' },
  { id: 'nabteb', category: 'EDUCATION', name: 'NABTEB Result Checker', code: 'NABTEB', brandColor: '#6440a4' },
  { id: 'jamb', category: 'EDUCATION', name: 'JAMB e-PIN', code: 'JAMB', brandColor: '#006d77' },
];
