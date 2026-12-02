/**
 * Deterministic sample data — lets anyone try the app with two clicks,
 * with no download and no network request.
 */
import { buildTable } from './data/table.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const REGIONS = [
  { region: 'North America', weight: 34, countries: ['United States', 'Canada', 'Mexico'], currency: 'USD' },
  { region: 'Europe', weight: 28, countries: ['Germany', 'United Kingdom', 'France', 'Netherlands', 'Sweden', 'Spain'], currency: 'EUR' },
  { region: 'Asia Pacific', weight: 24, countries: ['Japan', 'South Korea', 'Australia', 'Singapore', 'India'], currency: 'USD' },
  { region: 'Latin America', weight: 9, countries: ['Brazil', 'Chile', 'Colombia'], currency: 'USD' },
  { region: 'Middle East & Africa', weight: 5, countries: ['United Arab Emirates', 'South Africa', 'Israel'], currency: 'USD' },
];

const PRODUCTS = [
  { product: 'Aero Notebook 14"', category: 'Hardware', price: 1290 },
  { product: 'Aero Dock Pro', category: 'Hardware', price: 189 },
  { product: 'Field Recorder Mini', category: 'Audio', price: 249 },
  { product: 'Studio Mic Kit', category: 'Audio', price: 329 },
  { product: 'Orbit Desk Lamp', category: 'Home', price: 89 },
  { product: 'Cascade Water Bottle', category: 'Home', price: 34 },
  { product: 'Voyager Backpack 28L', category: 'Travel', price: 159 },
  { product: 'Signal Keyboard', category: 'Hardware', price: 139 },
  { product: 'Loom Tee', category: 'Apparel', price: 39 },
  { product: 'Trail Runner Cap', category: 'Apparel', price: 29 },
];

const CHANNELS = ['Web', 'Mobile app', 'Marketplace', 'Retail partner'];
const STATUSES = ['completed', 'completed', 'completed', 'completed', 'completed', 'completed', 'completed', 'refunded', 'pending', 'cancelled'];
const PLANS = ['Free', 'Free', 'Free', 'Pro', 'Pro', 'Team'];

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function pickWeighted(rand, list) {
  const total = list.reduce((sum, item) => sum + item.weight, 0);
  let roll = rand() * total;
  for (const item of list) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return list[list.length - 1];
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function createSampleData() {
  const rand = mulberry32(20261123);

  const customerCount = 900;
  const customersHeader = ['customer_id', 'customer_name', 'country', 'city', 'plan', 'signup_date', 'marketing_opt_in'];
  const customersRows = [];
  const countriesByCustomer = [];
  const cities = {
    'United States': ['Austin', 'Seattle', 'Brooklyn', 'Denver'],
    Canada: ['Toronto', 'Vancouver', 'Montreal'],
    Mexico: ['Mexico City', 'Guadalajara'],
    Germany: ['Berlin', 'Munich', 'Hamburg'],
    'United Kingdom': ['London', 'Manchester', 'Bristol'],
    France: ['Paris', 'Lyon'],
    Netherlands: ['Amsterdam', 'Rotterdam'],
    Sweden: ['Stockholm', 'Gothenburg'],
    Spain: ['Madrid', 'Barcelona'],
    Japan: ['Tokyo', 'Osaka', 'Fukuoka'],
    'South Korea': ['Seoul', 'Busan', 'Daejeon'],
    Australia: ['Sydney', 'Melbourne', 'Perth'],
    Singapore: ['Singapore'],
    India: ['Bengaluru', 'Mumbai', 'Pune'],
    Brazil: ['São Paulo', 'Rio de Janeiro'],
    Chile: ['Santiago'],
    Colombia: ['Bogotá', 'Medellín'],
    'United Arab Emirates': ['Dubai', 'Abu Dhabi'],
    'South Africa': ['Cape Town', 'Johannesburg'],
    Israel: ['Tel Aviv', 'Haifa'],
  };
  const firstNames = ['Mina', 'Jonas', 'Aisha', 'Lucas', 'Hana', 'Diego', 'Emma', 'Noah', 'Priya', 'Sofia', 'Yuki', 'Ethan', 'Zara', 'Omar', 'Clara', 'Mateo', 'Ines', 'Kai', 'Lena', 'Arjun'];
  const lastNames = ['Park', 'Weber', 'Okafor', 'Silva', 'Kim', 'Rossi', 'Novak', 'Haddad', 'Sharma', 'Fischer', 'Tanaka', 'Brown', 'Cohen', 'Mensah', 'Nguyen', 'Garcia', 'Kowalski', 'Andersen', 'Diallo', 'Reyes'];

  for (let i = 0; i < customerCount; i++) {
    const region = pickWeighted(rand, REGIONS);
    const country = pick(rand, region.countries);
    const city = pick(rand, cities[country] || ['Capital']);
    const name = `${pick(rand, firstNames)} ${pick(rand, lastNames)}`;
    const signup = new Date(Date.UTC(2024, 6, 1));
    signup.setUTCDate(signup.getUTCDate() + Math.floor(rand() * 520));
    customersRows.push([
      `C-${1000 + i}`,
      name,
      country,
      city,
      pick(rand, PLANS),
      isoDate(signup),
      rand() > 0.35 ? 'true' : 'false',
    ]);
    countriesByCustomer.push(country);
  }

  const ordersHeader = ['order_id', 'order_date', 'customer_id', 'product', 'category', 'channel', 'region', 'country', 'units', 'unit_price', 'discount', 'status'];
  const ordersRows = [];
  const start = Date.UTC(2025, 0, 1);
  const days = 365;

  for (let i = 0; i < 6000; i++) {
    const customerIndex = Math.floor(rand() * customerCount);
    const country = countriesByCustomer[customerIndex];
    const region = REGIONS.find((r) => r.countries.includes(country)) || REGIONS[0];
    const product = pick(rand, PRODUCTS);
    const day = Math.floor(rand() * days);
    const seasonal = 1 + 0.35 * Math.sin((day / days) * Math.PI * 2 - Math.PI / 2);
    const date = new Date(start + day * 86400000);
    const units = rand() < 0.62 ? 1 : rand() < 0.86 ? 2 : 1 + Math.floor(rand() * 4);
    const discount = rand() < 0.7 ? 0 : Number((rand() * 0.25).toFixed(2));
    ordersRows.push([
      `ORD-${String(100000 + i)}`,
      isoDate(date),
      `C-${1000 + customerIndex}`,
      product.product,
      product.category,
      pick(rand, CHANNELS),
      region.region,
      country,
      String(Math.max(1, Math.round(units * seasonal))),
      String(product.price),
      String(discount),
      pick(rand, STATUSES),
    ]);
  }

  // Keep the sample stable and readable: sort by date, then order id.
  ordersRows.sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : 1));

  const orders = buildTable({
    name: 'orders',
    header: ordersHeader,
    rows: ordersRows,
    delimiter: ',',
    source: 'sample',
    warnings: [],
  });
  const customers = buildTable({
    name: 'customers',
    header: customersHeader,
    rows: customersRows,
    delimiter: ',',
    source: 'sample',
    warnings: [],
  });

  return {
    tables: [orders, customers],
    queries: [
      {
        name: 'Revenue by region',
        sql: `SELECT region,\n       COUNT(*) AS orders,\n       ROUND(SUM(units * unit_price * (1 - discount)), 0) AS revenue\nFROM orders\nWHERE order_date >= '2025-07-01'\n  AND status = 'completed'\nGROUP BY region\nORDER BY revenue DESC`,
        chart: { type: 'bar', x: 'region', y: 'revenue' },
      },
      {
        name: 'Monthly revenue trend',
        sql: `SELECT substr(order_date, 1, 7) AS month,\n       ROUND(SUM(units * unit_price * (1 - discount)), 0) AS revenue\nFROM orders\nWHERE status = 'completed'\nGROUP BY month\nORDER BY month`,
        chart: { type: 'line', x: 'month', y: 'revenue' },
      },
      {
        name: 'Top countries by buyers',
        sql: `SELECT c.country,\n       COUNT(DISTINCT o.customer_id) AS buyers,\n       ROUND(AVG(o.units * o.unit_price), 2) AS avg_order_value\nFROM orders o\nJOIN customers c ON o.customer_id = c.customer_id\nWHERE o.status = 'completed'\nGROUP BY c.country\nORDER BY buyers DESC\nLIMIT 12`,
        chart: { type: 'bar', x: 'country', y: 'buyers' },
      },
      {
        name: 'Channel mix',
        sql: `SELECT channel, COUNT(*) AS orders, ROUND(AVG(discount) * 100, 1) AS avg_discount_pct\nFROM orders\nGROUP BY channel\nORDER BY orders DESC`,
        chart: { type: 'bar', x: 'channel', y: 'orders' },
      },
    ],
  };
}
