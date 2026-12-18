/* ------------------------------------------------------------------
   Gate: core engine (original, dependency-free, no network).

   A delayed or cancelled flight is worth a fixed sum under the rules
   that apply to the route you flew. Gate works out which regime covers
   the journey (EU261, UK261, Canada's APPR, the US DOT refund rule),
   how the great-circle distance puts the claim in a band, whether the
   reason the airline gave actually counts as "extraordinary
   circumstances", how much is due per passenger, and writes the claim
   letter and the escalation letter.

   This is a rule engine on the facts the person enters. It is not
   legal advice, it does not read tickets or boarding passes, and
   nothing leaves the tab.

   Exported as `GateCore` in the browser and as a CommonJS module for
   the test runner in node.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GateCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- airports: [code, city, country, region, lat, lon] ---------- */

  var AIRPORTS = [
  ["AMS", "Amsterdam", "Netherlands", "EU", 52.3086, 4.7639], ["CDG", "Paris", "France", "EU", 49.0128, 2.55], ["ORY", "Paris", "France", "EU", 48.7233, 2.3794], ["BVA", "Beauvais", "France", "EU", 49.4544, 2.1128],
  ["FRA", "Frankfurt", "Germany", "EU", 50.0333, 8.5706], ["MUC", "Munich", "Germany", "EU", 48.3538, 11.7861], ["TXL", "Berlin", "Germany", "EU", 52.5597, 13.2877], ["DUS", "Duesseldorf", "Germany", "EU", 51.2895, 6.7668],
  ["HAM", "Hamburg", "Germany", "EU", 53.6304, 9.9882], ["STR", "Stuttgart", "Germany", "EU", 48.6899, 9.222], ["CGN", "Cologne", "Germany", "EU", 50.8659, 7.1427], ["HAJ", "Hannover", "Germany", "EU", 52.4611, 9.6851],
  ["NUE", "Nuernberg", "Germany", "EU", 49.4987, 11.0781], ["LEJ", "Leipzig", "Germany", "EU", 51.4239, 12.2364], ["VIE", "Vienna", "Austria", "EU", 48.1103, 16.5697], ["ZRH", "Zurich", "Switzerland", "EU", 47.4647, 8.5492],
  ["GVA", "Geneva", "Switzerland", "EU", 46.2381, 6.109], ["BRU", "Brussels", "Belgium", "EU", 50.9014, 4.4844], ["LUX", "Luxemburg", "Luxembourg", "EU", 49.6233, 6.2044], ["LIS", "Lisbon", "Portugal", "EU", 38.7813, -9.1359],
  ["OPO", "Porto", "Portugal", "EU", 41.2481, -8.6814], ["FAO", "Faro", "Portugal", "EU", 37.0144, -7.9659], ["MAD", "Madrid", "Spain", "EU", 40.4719, -3.5626], ["BCN", "Barcelona", "Spain", "EU", 41.2971, 2.0785],
  ["PMI", "Palma de Mallorca", "Spain", "EU", 39.5517, 2.7388], ["AGP", "Malaga", "Spain", "EU", 36.6749, -4.4991], ["ALC", "Alicante", "Spain", "EU", 38.2822, -0.5582], ["VLC", "Valencia", "Spain", "EU", 39.4893, -0.4816],
  ["SVQ", "Sevilla", "Spain", "EU", 37.418, -5.8931], ["BIO", "Bilbao", "Spain", "EU", 43.3011, -2.9106], ["IBZ", "Ibiza", "Spain", "EU", 38.8729, 1.3731], ["TFS", "Tenerife", "Spain", "EU", 28.0445, -16.5725],
  ["LPA", "Gran Canaria", "Spain", "EU", 27.9319, -15.3866], ["ACE", "Arrecife", "Spain", "EU", 28.9455, -13.6052], ["FUE", "Fuerteventura", "Spain", "EU", 28.4527, -13.8638], ["FCO", "Rome", "Italy", "EU", 41.8003, 12.2389],
  ["MXP", "Milano", "Italy", "EU", 45.6306, 8.7281], ["LIN", "Milan", "Italy", "EU", 45.4451, 9.2767], ["BGY", "Bergamo", "Italy", "EU", 45.6739, 9.7042], ["VCE", "Venice", "Italy", "EU", 45.5053, 12.3519],
  ["NAP", "Naples", "Italy", "EU", 40.886, 14.2908], ["CTA", "Catania", "Italy", "EU", 37.4668, 15.0664], ["PMO", "Palermo", "Italy", "EU", 38.176, 13.091], ["BLQ", "Bologna", "Italy", "EU", 44.5354, 11.2887],
  ["FLR", "Florence", "Italy", "EU", 43.81, 11.2051], ["PSA", "Pisa", "Italy", "EU", 43.6839, 10.3927], ["TRN", "Torino", "Italy", "EU", 45.2008, 7.6496], ["BRI", "Bari", "Italy", "EU", 41.1389, 16.7606],
  ["CAG", "Cagliari", "Italy", "EU", 39.2515, 9.0543], ["ATH", "Athens", "Greece", "EU", 37.9364, 23.9445], ["SKG", "Thessaloniki", "Greece", "EU", 40.5197, 22.9709], ["HER", "Heraklion", "Greece", "EU", 35.3397, 25.1803],
  ["RHO", "Rhodos", "Greece", "EU", 36.4054, 28.0862], ["CHQ", "Chania", "Greece", "EU", 35.5317, 24.1497], ["CFU", "Kerkyra/corfu", "Greece", "EU", 39.6019, 19.9117], ["KGS", "Kos", "Greece", "EU", 36.7933, 27.0917],
  ["JMK", "Mykonos", "Greece", "EU", 37.4351, 25.3481], ["JTR", "Thira", "Greece", "EU", 36.3992, 25.4793], ["DUB", "Dublin", "Ireland", "EU", 53.4213, -6.2701], ["SNN", "Shannon", "Ireland", "EU", 52.702, -8.9248],
  ["ORK", "Cork", "Ireland", "EU", 51.8413, -8.4911], ["CPH", "Copenhagen", "Denmark", "EU", 55.6179, 12.656], ["ARN", "Stockholm", "Sweden", "EU", 59.6519, 17.9186], ["GOT", "Gothenborg", "Sweden", "EU", 57.6628, 12.2798],
  ["OSL", "Oslo", "Norway", "EU", 60.121, 11.0502], ["BGO", "Bergen", "Norway", "EU", 60.2934, 5.2181], ["SVG", "Stavanger", "Norway", "EU", 58.8767, 5.6378], ["HEL", "Helsinki", "Finland", "EU", 60.3172, 24.9633],
  ["TLL", "Tallinn-ulemiste International", "Estonia", "EU", 59.4133, 24.8328], ["RIX", "Riga", "Latvia", "EU", 56.9236, 23.9711], ["VNO", "Vilnius", "Lithuania", "EU", 54.6341, 25.2858], ["WAW", "Warsaw", "Poland", "EU", 52.1657, 20.9671],
  ["KRK", "Krakow", "Poland", "EU", 50.0777, 19.7848], ["GDN", "Gdansk", "Poland", "EU", 54.3776, 18.4662], ["PRG", "Prague", "Czech Republic", "EU", 50.1008, 14.26], ["BUD", "Budapest", "Hungary", "EU", 47.4298, 19.2611],
  ["OTP", "Bucharest", "Romania", "EU", 44.5711, 26.085], ["CLJ", "Cluj-napoca", "Romania", "EU", 46.7852, 23.6862], ["SOF", "Sofia", "Bulgaria", "EU", 42.6967, 23.4114], ["VAR", "Varna", "Bulgaria", "EU", 43.2321, 27.8251],
  ["BOJ", "Bourgas", "Bulgaria", "EU", 42.5696, 27.5152], ["ZAG", "Zagreb", "Croatia", "EU", 45.7429, 16.0688], ["SPU", "Split", "Croatia", "EU", 43.5389, 16.298], ["DBV", "Dubrovnik", "Croatia", "EU", 42.5614, 18.2682],
  ["LJU", "Ljubljana", "Slovenia", "EU", 46.2237, 14.4576], ["KEF", "Keflavik", "Iceland", "EU", 63.985, -22.6056], ["MLA", "Malta", "Malta", "EU", 35.8575, 14.4775], ["LCA", "Larnaca", "Cyprus", "EU", 34.8751, 33.6249],
  ["PFO", "Paphos", "Cyprus", "EU", 34.718, 32.4857], ["NCE", "Nice", "France", "EU", 43.6584, 7.2159], ["LHR", "London", "United Kingdom", "UK", 51.4706, -0.4619], ["LGW", "London", "United Kingdom", "UK", 51.1481, -0.1903],
  ["STN", "London", "United Kingdom", "UK", 51.885, 0.235], ["LTN", "London", "United Kingdom", "UK", 51.8747, -0.3683], ["MAN", "Manchester", "United Kingdom", "UK", 53.3537, -2.275], ["EDI", "Edinburgh", "United Kingdom", "UK", 55.95, -3.3725],
  ["GLA", "Glasgow", "United Kingdom", "UK", 55.8719, -4.4331], ["BHX", "Birmingham", "United Kingdom", "UK", 52.4539, -1.748], ["BRS", "Bristol", "United Kingdom", "UK", 51.3827, -2.7191], ["BFS", "Belfast", "United Kingdom", "UK", 54.6575, -6.2158],
  ["NCL", "Newcastle", "United Kingdom", "UK", 55.0375, -1.6917], ["LPL", "Liverpool", "United Kingdom", "UK", 53.3336, -2.8497], ["EMA", "East Midlands", "United Kingdom", "UK", 52.8311, -1.3281], ["ABZ", "Aberdeen", "United Kingdom", "UK", 57.2019, -2.1978],
  ["JFK", "New York", "United States", "US", 40.6398, -73.7789], ["EWR", "Newark", "United States", "US", 40.6925, -74.1687], ["LGA", "New York", "United States", "US", 40.7772, -73.8726], ["BOS", "Boston", "United States", "US", 42.3643, -71.0052],
  ["IAD", "Washington", "United States", "US", 38.9445, -77.4558], ["DCA", "Washington", "United States", "US", 38.8521, -77.0377], ["BWI", "Baltimore", "United States", "US", 39.1754, -76.6683], ["PHL", "Philadelphia", "United States", "US", 39.8719, -75.2411],
  ["ATL", "Atlanta", "United States", "US", 33.6367, -84.4281], ["MIA", "Miami", "United States", "US", 25.7932, -80.2906], ["MCO", "Orlando", "United States", "US", 28.4294, -81.309], ["FLL", "Fort Lauderdale", "United States", "US", 26.0726, -80.1527],
  ["TPA", "Tampa", "United States", "US", 27.9755, -82.5332], ["ORD", "Chicago", "United States", "US", 41.9786, -87.9048], ["MDW", "Chicago", "United States", "US", 41.786, -87.7524], ["DTW", "Detroit", "United States", "US", 42.2124, -83.3534],
  ["MSP", "Minneapolis", "United States", "US", 44.882, -93.2218], ["DFW", "Dallas-Fort Worth", "United States", "US", 32.8968, -97.038], ["IAH", "Houston", "United States", "US", 29.9844, -95.3414], ["AUS", "Austin", "United States", "US", 30.1945, -97.6699],
  ["DEN", "Denver", "United States", "US", 39.8617, -104.673], ["PHX", "Phoenix", "United States", "US", 33.4343, -112.012], ["LAS", "Las Vegas", "United States", "US", 36.0801, -115.152], ["LAX", "Los Angeles", "United States", "US", 33.9425, -118.408],
  ["SFO", "San Francisco", "United States", "US", 37.619, -122.375], ["SJC", "San Jose", "United States", "US", 37.3626, -121.929], ["OAK", "Oakland", "United States", "US", 37.7213, -122.221], ["SEA", "Seattle", "United States", "US", 47.449, -122.309],
  ["SAN", "San Diego", "United States", "US", 32.7336, -117.19], ["PDX", "Portland", "United States", "US", 45.5887, -122.598], ["SLC", "Salt Lake City", "United States", "US", 40.7884, -111.978], ["HNL", "Honolulu", "United States", "US", 21.3206, -157.9242],
  ["BNA", "Nashville", "United States", "US", 36.1245, -86.6782], ["RDU", "Raleigh-durham", "United States", "US", 35.8776, -78.7875], ["STL", "St. Louis", "United States", "US", 38.7487, -90.37], ["MCI", "Kansas City", "United States", "US", 39.2976, -94.7139],
  ["YYZ", "Toronto", "Canada", "CA", 43.6772, -79.6306], ["YVR", "Vancouver", "Canada", "CA", 49.1939, -123.184], ["YUL", "Montreal", "Canada", "CA", 45.4706, -73.7408], ["YYC", "Calgary", "Canada", "CA", 51.1139, -114.02],
  ["YOW", "Ottawa", "Canada", "CA", 45.3225, -75.6692], ["YEG", "Edmonton", "Canada", "CA", 53.3097, -113.58], ["YHZ", "Halifax", "Canada", "CA", 44.8808, -63.5086], ["YQB", "Quebec", "Canada", "CA", 46.7911, -71.3933],
  ["ICN", "Seoul", "South Korea", "", 37.4691, 126.451], ["GMP", "Seoul", "South Korea", "", 37.5583, 126.791], ["CJU", "Cheju", "South Korea", "", 33.5113, 126.493], ["PUS", "Busan", "South Korea", "", 35.1795, 128.938],
  ["HND", "Tokyo", "Japan", "", 35.5523, 139.78], ["NRT", "Tokyo", "Japan", "", 35.7647, 140.386], ["KIX", "Osaka", "Japan", "", 34.4273, 135.244], ["ITM", "Osaka", "Japan", "", 34.7855, 135.438],
  ["FUK", "Fukuoka", "Japan", "", 33.5859, 130.451], ["CTS", "Sapporo", "Japan", "", 42.7752, 141.692], ["NGO", "Nagoya", "Japan", "", 34.8584, 136.805], ["PVG", "Shanghai", "China", "", 31.1434, 121.805],
  ["SHA", "Shanghai", "China", "", 31.1979, 121.336], ["PEK", "Beijing", "China", "", 40.0801, 116.585], ["PKX", "Beijing", "China", "", 39.5099, 116.4109], ["CAN", "Guangzhou", "China", "", 23.3924, 113.299],
  ["SZX", "Shenzhen", "China", "", 22.6393, 113.811], ["CTU", "Chengdu", "China", "", 30.5785, 103.947], ["HKG", "Hong Kong", "Hong Kong", "", 22.3089, 113.915], ["TPE", "Taipei", "Taiwan", "", 25.0777, 121.233],
  ["KHH", "Kaohsiung", "Taiwan", "", 22.5771, 120.35], ["SIN", "Singapore", "Singapore", "", 1.3502, 103.994], ["BKK", "Bangkok", "Thailand", "", 13.6811, 100.747], ["DMK", "Bangkok", "Thailand", "", 13.9126, 100.607],
  ["HKT", "Phuket", "Thailand", "", 8.1132, 98.3169], ["CNX", "Chiang Mai", "Thailand", "", 18.7668, 98.9626], ["KUL", "Kuala Lumpur", "Malaysia", "", 2.7456, 101.71], ["CGK", "Jakarta", "Indonesia", "", -6.1256, 106.656],
  ["DPS", "Denpasar", "Indonesia", "", -8.7482, 115.167], ["MNL", "Manila", "Philippines", "", 14.5086, 121.02], ["CEB", "Cebu", "Philippines", "", 10.3075, 123.979], ["SGN", "Ho Chi Minh City", "Vietnam", "", 10.8188, 106.652],
  ["HAN", "Hanoi", "Vietnam", "", 21.2212, 105.807], ["DAD", "Danang", "Vietnam", "", 16.0439, 108.199], ["DEL", "Delhi", "India", "", 28.5665, 77.1031], ["BOM", "Mumbai", "India", "", 19.0887, 72.8679],
  ["BLR", "Bangalore", "India", "", 13.1979, 77.7063], ["MAA", "Madras", "India", "", 12.99, 80.1693], ["CCU", "Kolkata", "India", "", 22.6547, 88.4467], ["HYD", "Hyderabad", "India", "", 17.2313, 78.4299],
  ["COK", "Kochi", "India", "", 10.152, 76.4019], ["KTM", "Kathmandu", "Nepal", "", 27.6966, 85.3591], ["DAC", "Dhaka", "Bangladesh", "", 23.8433, 90.3978], ["CMB", "Colombo", "Sri Lanka", "", 7.1808, 79.8841],
  ["MLE", "Male", "Maldives", "", 4.1918, 73.5291], ["TAS", "Tashkent", "Uzbekistan", "", 41.2579, 69.2812], ["ALA", "Alma-ata", "Kazakhstan", "", 43.3521, 77.0405], ["TSE", "Tselinograd", "Kazakhstan", "", 51.0222, 71.4669],
  ["SYD", "Sydney", "Australia", "", -33.9461, 151.177], ["MEL", "Melbourne", "Australia", "", -37.6733, 144.843], ["BNE", "Brisbane", "Australia", "", -27.3842, 153.117], ["PER", "Perth", "Australia", "", -31.9403, 115.967],
  ["AKL", "Auckland", "New Zealand", "", -37.0081, 174.792], ["CHC", "Christchurch", "New Zealand", "", -43.4894, 172.532], ["OOL", "Coolangatta", "Australia", "", -28.1644, 153.505], ["ZQN", "Queenstown International", "New Zealand", "", -45.0211, 168.739],
  ["DXB", "Dubai", "United Arab Emirates", "", 25.2528, 55.3644], ["AUH", "Abu Dhabi", "United Arab Emirates", "", 24.433, 54.6511], ["DOH", "Doha", "Qatar", "", 25.2731, 51.6081], ["JED", "Jeddah", "Saudi Arabia", "", 21.6796, 39.1565],
  ["RUH", "Riyadh", "Saudi Arabia", "", 24.9576, 46.6988], ["KWI", "Kuwait", "Kuwait", "", 29.2266, 47.9689], ["BAH", "Bahrain", "Bahrain", "", 26.2708, 50.6336], ["MCT", "Muscat", "Oman", "", 23.5933, 58.2844],
  ["AMM", "Amman", "Jordan", "", 31.7226, 35.9932], ["TLV", "Tel-aviv", "Israel", "", 32.0114, 34.8867], ["BEY", "Beirut", "Lebanon", "", 33.8209, 35.4884], ["IST", "Istanbul", "Turkey", "", 41.2753, 28.7519],
  ["SAW", "Istanbul", "Turkey", "", 40.8986, 29.3092], ["AYT", "Antalya", "Turkey", "", 36.8987, 30.8005], ["ESB", "Ankara", "Turkey", "", 40.1281, 32.9951], ["ADB", "Izmir", "Turkey", "", 38.2924, 27.157],
  ["IKA", "Tehran", "Iran", "", 35.4161, 51.1522], ["JNB", "Johannesburg", "South Africa", "", -26.1392, 28.246], ["CPT", "Cape Town", "South Africa", "", -33.9648, 18.6017], ["DUR", "Durban", "South Africa", "", -29.6144, 31.1197],
  ["CAI", "Cairo", "Egypt", "", 30.1219, 31.4056], ["CMN", "Casablanca", "Morocco", "", 33.3675, -7.59], ["RAK", "Marrakech", "Morocco", "", 31.6069, -8.0363], ["TUN", "Tunis", "Tunisia", "", 36.851, 10.2272],
  ["ALG", "Algier", "Algeria", "", 36.691, 3.2154], ["ADD", "Addis Ababa", "Ethiopia", "", 8.9779, 38.7993], ["NBO", "Nairobi", "Kenya", "", -1.3192, 36.9278], ["LOS", "Lagos", "Nigeria", "", 6.5774, 3.3212],
  ["ABV", "Abuja", "Nigeria", "", 9.0068, 7.2632], ["ACC", "Accra", "Ghana", "", 5.6052, -0.1668], ["DAR", "Dar Es Salaam", "Tanzania", "", -6.8781, 39.2026], ["EBB", "Entebbe", "Uganda", "", 0.0424, 32.4435],
  ["MRU", "Plaisance", "Mauritius", "", -20.4302, 57.6836], ["MEX", "Mexico City", "Mexico", "", 19.4363, -99.0721], ["CUN", "Cancun", "Mexico", "", 21.0365, -86.8771], ["GDL", "Guadalajara", "Mexico", "", 20.5218, -103.311],
  ["MTY", "Monterrey", "Mexico", "", 25.7785, -100.107], ["GRU", "Sao Paulo", "Brazil", "", -23.4356, -46.4731], ["GIG", "Rio De Janeiro", "Brazil", "", -22.81, -43.2506], ["SDU", "Rio De Janeiro", "Brazil", "", -22.9105, -43.1631],
  ["EZE", "Buenos Aires", "Argentina", "", -34.8222, -58.5358], ["AEP", "Buenos Aires", "Argentina", "", -34.5592, -58.4156], ["SCL", "Santiago", "Chile", "", -33.393, -70.7858], ["LIM", "Lima", "Peru", "", -12.0219, -77.1143],
  ["BOG", "Bogota", "Colombia", "", 4.7016, -74.1469], ["MDE", "Rio Negro", "Colombia", "", 6.1645, -75.4231], ["PTY", "Panama City", "Panama", "", 9.0714, -79.3835], ["SJO", "San Jose", "Costa Rica", "", 9.9939, -84.2088],
  ["HAV", "Havana", "Cuba", "", 22.9892, -82.4091], ["SDQ", "Santo Domingo", "Dominican Republic", "", 18.4297, -69.6689], ["PUJ", "Punta Cana", "Dominican Republic", "", 18.5674, -68.3634], ["UIO", "Quito", "Ecuador", "", -0.1292, -78.3575],
  ["GYE", "Guayaquil", "Ecuador", "", -2.1574, -79.8836], ["MVD", "Montevideo", "Uruguay", "", -34.8384, -56.0308]
];

  var BY_CODE = {};
  AIRPORTS.forEach(function (a) {
    BY_CODE[a[0]] = { code: a[0], city: a[1], country: a[2], region: a[3], lat: a[4], lon: a[5] };
  });

  function str(s) { return s == null ? "" : String(s); }

  function cleanCode(s) { return str(s).trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3); }

  function lookup(code) {
    var c = cleanCode(code);
    return BY_CODE[c] || null;
  }

  function airportList() {
    return AIRPORTS.map(function (a) { return BY_CODE[a[0]]; });
  }

  /* ---------- distance ---------- */

  function rad(x) { return x * Math.PI / 180; }

  function haversineKm(lat1, lon1, lat2, lon2) {
    var R = 6371;
    var dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function distanceKm(fromCode, toCode) {
    var a = lookup(fromCode), b = lookup(toCode);
    if (!a || !b) return null;
    if (a.code === b.code) return 0;
    return Math.round(haversineKm(a.lat, a.lon, b.lat, b.lon) * 10) / 10;
  }

  /* EU261 bands: 1 500 km or less / more than 1 500 and up to 3 500 / more than 3 500. */
  function bandFor(km) {
    var k = Number(km);
    if (!isFinite(k) || k <= 0) return null;
    if (k <= 1500) return "short";
    if (k <= 3500) return "medium";
    return "long";
  }

  /* The 50 % reduction window for a re-routed journey (Art. 7(2)): 2 h / 3 h / 4 h. */
  var CUT_MIN = { short: 120, medium: 180, long: 240 };

  /* ---------- regimes ---------- */

  var REGIMES = {
    EU: {
      code: "EU", name: "EU261", currency: "EUR", symbol: "€",
      law: "Regulation (EC) No 261/2004",
      amounts: { short: 250, medium: 400, long: 600 },
      half: { short: 125, medium: 200, long: 300 },
      care: { short: 120, medium: 180, long: 240 }
    },
    UK: {
      code: "UK", name: "UK261", currency: "GBP", symbol: "£",
      law: "UK Regulation (EC) No 261/2004 (UK261)",
      amounts: { short: 220, medium: 350, long: 520 },
      half: { short: 110, medium: 175, long: 260 },
      care: { short: 120, medium: 180, long: 240 }
    },
    CA: {
      code: "CA", name: "APPR", currency: "CAD", symbol: "C$",
      law: "Air Passenger Protection Regulations (SOR/2019-150)",
      amounts: { large: [400, 700, 1000], small: [125, 250, 500] },
      denied: [900, 1800, 2400],
      refund: { large: 400, small: 125 }
    },
    US: {
      code: "US", name: "US DOT", currency: "USD", symbol: "US$",
      law: "14 CFR Part 260 (refunds) and Part 250 (oversales)"
    }
  };

  /*
     Which rules cover the journey.
     EU261: departing any EU/EEA/Swiss airport on any airline, or arriving at
            one on an EU/EEA/Swiss-licensed carrier.
     UK261: departing any UK airport on any airline; arriving in the UK on a
            UK or EU carrier; arriving in the EU on a UK carrier.
     APPR:  any flight to, from or within Canada.
     US DOT: any flight to, from or within the United States.
  */
  function regimesFor(fromCode, toCode, carrier) {
    var o = lookup(fromCode), d = lookup(toCode);
    var list = [];
    if (!o || !d) return list;
    var c = carrier === "uk" ? "uk" : carrier === "eu" ? "eu" : "other";
    if (o.region === "EU" || (d.region === "EU" && c === "eu")) list.push("EU");
    if (o.region === "UK" || (d.region === "UK" && (c === "uk" || c === "eu")) || (d.region === "EU" && c === "uk")) list.push("UK");
    if (o.region === "CA" || d.region === "CA") list.push("CA");
    if (o.region === "US" || d.region === "US") list.push("US");
    return list;
  }

  /* ---------- the reasons airlines give ----------
     eu:  "yes" | "no" | "maybe": foreseeable extraordinary under EU261/UK261
     ca:  "control" | "safety" | "outside" | "mixed": the APPR category
  */

  var REASONS = [
    {
      id: "technical", en: "Technical fault or mechanical issue", ko: "기술적 결함 · 정비 문제",
      eu: "no", ca: "control", case: "C-549/07 Wallentin-Hermann; C-257/14 van der Lans",
      note: "A technical problem that comes to light in maintenance or in operation is part of running an airline. The Court of Justice has held it is not an extraordinary circumstance, even when it was unexpected and not caused by poor maintenance.",
      noteKo: "정비나 운항 중 드러난 기술적 문제는 항공사가 원래 감당해야 하는 일입니다. 예상치 못했고 정비 잘못도 아니더라도 특별한 사정이 아니라고 유럽사법재판소가 판단했습니다."
    },
    {
      id: "crew", en: "Crew shortage or crew illness", ko: "승무원 부족 · 승무원 병가",
      eu: "no", ca: "control", case: "Commission guidelines C/2024/5687, 5.2.2",
      note: "A crew member who is unexpectedly absent shortly before departure, through illness or even death, is not an extraordinary circumstance (Commission interpretative guidelines, 2024).",
      noteKo: "출발 직전 승무원이 갑자기 병가를 내거나 부족한 것은 특별한 사정이 아닙니다(유럽연합집행위원회 2024 해설지침)."
    },
    {
      id: "strike_airline", en: "Strike by the airline's own staff", ko: "항공사 직원 파업",
      eu: "no", ca: "control", case: "C-28/20 Airhelp v SAS",
      note: "A strike over pay or working conditions is internal to the airline, even if a union called it or it followed a restructuring. Only a strike over demands that only the public authorities can meet can be extraordinary.",
      noteKo: "임금·근로조건을 둔 항공사 직원 파업은 항공사 내부의 일입니다. 노조가 불렀거나 구조조정 뒤에 벌어졌어도 마찬가지이고, 공공당국만 답할 수 있는 요구로 벌어진 파업만 특별한 사정이 될 수 있습니다."
    },
    {
      id: "strike_atc", en: "Air traffic control strike or ATC restriction", ko: "항공교통관제 파업 · 관제 제한",
      eu: "yes", ca: "outside", case: "Recital 15; C-28/20",
      note: "An air traffic management decision or an external ATC strike is outside the airline's control and may be extraordinary, if the airline also took all reasonable measures.",
      noteKo: "관제 당국의 결정이나 항공교통관제 직원의 파업은 항공사 밖의 일로 특별한 사정이 될 수 있습니다. 다만 항공사가 합리적인 모든 조치를 다했다는 점도 함께 증명해야 합니다."
    },
    {
      id: "strike_airport", en: "Airport staff or ground handler strike", ko: "공항 직원 · 지상조업사 파업",
      eu: "yes", ca: "outside", case: "Commission guidelines 5.2.3(i)",
      note: "A strike by airport staff or a ground handler is external to the airline and may be extraordinary.",
      noteKo: "공항 직원이나 지상조업사의 파업은 항공사 밖의 일로 특별한 사정이 될 수 있습니다."
    },
    {
      id: "weather", en: "Severe weather", ko: "악천후",
      eu: "yes", ca: "outside", case: "Recital 14; C-108/26",
      note: "Weather conditions incompatible with operating the flight safely can be extraordinary. The airline must still show that it took all reasonable measures to avoid the delay.",
      noteKo: "안전하게 운항할 수 없는 기상 조건은 특별한 사정이 될 수 있습니다. 다만 항공사가 지연을 피하기 위해 합리적인 모든 조치를 했다는 점을 함께 증명해야 합니다."
    },
    {
      id: "security", en: "Security alert or police closure", ko: "보안 경보 · 경찰 통제",
      eu: "yes", ca: "outside", case: "Recital 14",
      note: "Security risks and closures ordered by the authorities are external to the airline and may be extraordinary.",
      noteKo: "보안 위험과 당국이 명한 폐쇄는 항공사 밖의 일로 특별한 사정이 될 수 있습니다."
    },
    {
      id: "bird", en: "Bird strike", ko: "조류 충돌",
      eu: "yes", ca: "outside", case: "C-501/17 Germanwings",
      note: "A bird strike is not inherent in the normal operation of an aircraft and may be extraordinary, even if it caused no damage (C-501/17).",
      noteKo: "조류 충돌은 항공기 운항에서 원래 일어나는 일이 아니므로, 피해가 없었더라도 특별한 사정이 될 수 있습니다."
    },
    {
      id: "medical", en: "Medical emergency on board", ko: "기내 의료 응급 상황",
      eu: "maybe", ca: "outside", case: "Commission guidelines; Regulation (EU) 2026/2202 recital",
      note: "Courts have accepted a medical emergency on board as extraordinary in several cases, and the 2026 revision of EU261 lists it. It depends on the facts.",
      noteKo: "여러 판결에서 기내 의료 응급 상황을 특별한 사정으로 인정했고 2026년 개정 EU261도 이를 예시로 들었습니다. 사실관계에 따라 갈립니다."
    },
    {
      id: "unruly", en: "Unruly passenger", ko: "기내 난동 승객",
      eu: "maybe", ca: "outside", case: "C-74/19 LE v TAP",
      note: "An unruly passenger can be extraordinary, but only where the airline took all reasonable measures (C-74/19).",
      noteKo: "난동 승객은 특별한 사정이 될 수 있지만, 항공사가 합리적인 모든 조치를 취한 경우에만 그렇습니다(C-74/19)."
    },
    {
      id: "volcano", en: "Volcano or natural disaster", ko: "화산 · 자연재해",
      eu: "yes", ca: "outside", case: "C-12/11 McDonagh",
      note: "A volcanic eruption or another natural disaster that closes airspace is extraordinary (C-12/11).",
      noteKo: "영공을 닫게 한 화산 폭발이나 자연재해는 특별한 사정입니다(C-12/11)."
    },
    {
      id: "war", en: "Airspace closure or political instability", ko: "영공 폐쇄 · 정치 불안",
      eu: "yes", ca: "outside", case: "Recital 14",
      note: "Political instability and an airspace closure ordered by authorities are external and may be extraordinary.",
      noteKo: "정치 불안과 당국의 영공 폐쇄는 항공사 밖의 일로 특별한 사정이 될 수 있습니다."
    },
    {
      id: "airport", en: "Airport closure or congestion", ko: "공항 폐쇄 · 혼잡",
      eu: "maybe", ca: "outside", case: "Recital 14",
      note: "Congestion at a congested airport caused by bad weather can be extraordinary. Routine capacity limits are part of the airline's planning.",
      noteKo: "악천후 때문에 붐비는 공항의 혼잡은 특별한 사정이 될 수 있습니다. 그러나 늘 있는 공항 용량 한계는 항공사가 감당할 몫입니다."
    },
    {
      id: "manufacturer", en: "Hidden manufacturing defect ordered by the maker or regulator", ko: "제작사·당국이 밝힌 숨은 제조 결함",
      eu: "yes", ca: "safety", case: "Commission guidelines 5.2.2",
      note: "A hidden manufacturing defect revealed by the manufacturer or a competent authority is extraordinary, even if the airline knew months earlier.",
      noteKo: "제작사나 당국이 밝힌 숨은 제조 결함은 특별한 사정입니다. 항공사가 몇 달 전에 알았더라도 마찬가지입니다."
    },
    {
      id: "schema", en: "Airline schedule or connection planning", ko: "항공사 스케줄 · 환승 계획",
      eu: "no", ca: "control", case: "Commission guidelines 5.2",
      note: "The airline's own schedule and connection planning are internal and never extraordinary.",
      noteKo: "항공사가 짠 스케줄과 환승 계획은 내부의 일이고 특별한 사정이 아닙니다."
    },
    {
      id: "none", en: "No reason was given", ko: "이유를 알려주지 않음",
      eu: "no", ca: "control", case: "Article 5(3), burden of proof",
      note: "The airline carries the burden of proving extraordinary circumstances. If it gave no reason, it has shown no exemption, and the claim stands.",
      noteKo: "특별한 사정이 있다는 것은 항공사가 증명할 책임이 있습니다. 이유를 대지 않았다면 면제 사유를 보여 주지 못한 것이니 청구는 그대로 유효합니다."
    },
    {
      id: "other", en: "Another reason", ko: "그 밖의 이유",
      eu: "maybe", ca: "mixed", case: "Article 5(3)",
      note: "Assessed case by case. The airline must prove both that the cause was extraordinary and that it took all reasonable measures to avoid the delay.",
      noteKo: "개별 사안에 따라 다릅니다. 항공사가 원인이 특별했고 지연을 피하기 위해 합리적인 모든 조치를 했다는 점을 모두 증명해야 합니다."
    }
  ];

  var REASON_BY_ID = {};
  REASONS.forEach(function (r) { REASON_BY_ID[r.id] = r; });

  function reasonById(id) { return REASON_BY_ID[id] || REASON_BY_ID.other; }

  /* ---------- money ---------- */

  function formatMoney(amount, currency) {
    var n = Math.round(Number(amount) || 0);
    var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var sign = n < 0 ? "-" : "";
    if (currency === "EUR") return sign + "€" + s;
    if (currency === "GBP") return sign + "£" + s;
    if (currency === "CAD") return sign + "C$" + s;
    if (currency === "USD") return sign + "US$" + s;
    return sign + s;
  }

  /* ---------- EU261 / UK261 ---------- */

  function assessEU(i, code) {
    var R = REGIMES[code];
    var band = bandFor(i.distanceKm);
    var base = R.amounts[band];
    var half = R.half[band];
    var cut = CUT_MIN[band];
    var r = reasonById(i.reason);
    var extr = r.eu;
    var d = i.delayMin;
    var out = {
      regime: code, currency: R.currency, band: band, status: "eligible",
      perPassenger: base, total: base * i.passengers, article: "", notes: []
    };

    if (i.event === "delay") {
      out.article = "Art. 7(1)" + (band === "short" ? "(a)" : band === "medium" ? "(b)" : "(c)");
      if (d < 180) {
        out.status = "no_delay"; out.perPassenger = 0;
      } else if (extr === "yes") {
        out.status = "extraordinary"; out.perPassenger = 0;
        out.notes.push("extraordinary_burden", "care_due");
      } else if (band === "long" && d < 240) {
        out.status = "half"; out.perPassenger = half;
        out.article += " + Art. 7(2)";
        out.notes.push("long_half", "care_due");
      } else {
        if (extr === "maybe") out.notes.push("maybe_extra");
        out.notes.push("care_due");
      }
      if (d >= 180) out.notes.push("five_hour_refund");
    } else if (i.event === "cancel") {
      out.article = "Art. 5(1)(c)(iii) + Art. 7(1)" + (band === "short" ? "(a)" : band === "medium" ? "(b)" : "(c)");
      if (i.noticeDays >= 14) {
        out.status = "no_notice"; out.perPassenger = 0;
      } else if (extr === "yes") {
        out.status = "extraordinary"; out.perPassenger = 0;
        out.notes.push("extraordinary_burden", "refund_or_reroute");
      } else if (i.rebooked && i.noticeDays >= 7 && i.earlyMin <= 120 && d < 240) {
        out.status = "no_reroute"; out.perPassenger = 0;
        out.notes.push("reroute_window");
      } else if (i.rebooked && i.noticeDays < 7 && i.earlyMin <= 60 && d < 120) {
        out.status = "no_reroute"; out.perPassenger = 0;
        out.notes.push("reroute_window");
      } else if (i.rebooked && d <= cut) {
        out.status = "half"; out.perPassenger = half;
        out.notes.push("reroute_half", "care_due");
        if (extr === "maybe") out.notes.push("maybe_extra");
      } else {
        if (extr === "maybe") out.notes.push("maybe_extra");
        out.notes.push("care_due");
      }
      if (out.status !== "no_notice") out.notes.push("refund_or_reroute");
    } else if (i.event === "denied") {
      out.article = "Art. 4(3) + Art. 7(1)" + (band === "short" ? "(a)" : band === "medium" ? "(b)" : "(c)");
      /* Compensation for denied boarding is fixed; the exemption in Art. 5(3) applies to cancellation and long delay, not to Art. 4. */
      if (i.volunteer) {
        out.status = "volunteer"; out.perPassenger = 0;
        out.notes.push("volunteer_first");
      } else if (i.rebooked && d <= cut) {
        out.status = "half"; out.perPassenger = half;
        out.notes.push("reroute_half", "care_due");
      } else {
        out.notes.push("care_due", "volunteer_first");
      }
    }

    out.total = out.perPassenger * i.passengers;
    return out;
  }

  /* ---------- Canada APPR ---------- */

  function assessCA(i) {
    var R = REGIMES.CA;
    var r = reasonById(i.reason);
    var kind = r.ca;
    var size = i.carrierSize === "small" ? "small" : "large";
    var d = i.delayMin;
    var out = { regime: "CA", currency: "CAD", band: null, status: "eligible", perPassenger: 0, total: 0, article: "", notes: [] };

    if (i.event === "denied") {
      out.article = "s. 20(1) APPR";
      /* Denied boarding is either within the carrier's control (overbooking, a commercial swap) or required for safety. */
      if (kind === "safety") { out.status = "no_control"; out.notes.push("ca_safety"); }
      else if (i.volunteer) { out.status = "volunteer"; out.notes.push("volunteer_first"); }
      else {
        var amt = d < 360 ? 900 : d < 540 ? 1800 : 2400;
        out.perPassenger = amt;
        out.notes.push("ca_denied_pay48");
      }
    } else if (i.event === "refund") {
      out.article = "s. 19(2) APPR";
      if (kind !== "control") { out.status = "no_control"; }
      else { out.perPassenger = R.refund[size]; out.notes.push("ca_refund_comp"); }
    } else {
      out.article = "s. 19(1) APPR";
      if (kind !== "control") { out.status = "no_control"; out.notes.push("ca_no_control_oblig"); }
      else if (i.event === "cancel" && i.noticeDays >= 14) { out.status = "no_notice"; }
      else if (i.event === "delay" && d < 180) { out.status = "no_delay"; }
      else {
        var arr = R.amounts[size];
        out.perPassenger = d < 360 ? arr[0] : d < 540 ? arr[1] : arr[2];
        if (i.event === "cancel" && !i.rebooked) {
          // passenger chose a refund instead of rebooking: fixed compensation (s. 19(2))
          out.perPassenger = R.refund[size];
          out.notes.push("ca_refund_comp");
        }
        out.notes.push("ca_30days");
      }
    }
    out.total = out.perPassenger * i.passengers;
    return out;
  }

  /* ---------- US DOT ---------- */

  function assessUS(i) {
    var o = lookup(i.from), d2 = lookup(i.to);
    var domestic = !!(o && d2 && o.region === "US" && d2.region === "US");
    var out = { regime: "US", currency: "USD", band: null, status: "no_cash", perPassenger: 0, total: 0, article: "", notes: [], domestic: domestic };
    var d = i.delayMin;

    if (i.event === "cancel") {
      out.status = "refund";
      out.article = "14 CFR 260.6";
      out.notes.push("us_refund_auto");
    } else if (i.event === "delay") {
      var sig = domestic ? 180 : 360;
      if (d >= sig) {
        out.status = "refund";
        out.article = "14 CFR 260.6";
        out.notes.push("us_refund_auto", "us_significant");
      } else {
        out.status = "no_cash";
        out.notes.push("us_no_delay_comp", "us_significant");
      }
    } else if (i.event === "denied") {
      out.article = "14 CFR 250.5";
      if (i.volunteer) {
        out.status = "volunteer"; out.notes.push("volunteer_first");
      } else if (d <= 60) {
        out.status = "denied_none";
      } else if ((domestic && d < 120) || (!domestic && d < 240)) {
        out.status = "denied_cap"; out.perPassenger = 1075; out.notes.push("us_cap_1075");
      } else {
        out.status = "denied_cap"; out.perPassenger = 2150; out.notes.push("us_cap_2150");
      }
    }
    out.total = out.perPassenger * i.passengers;
    return out;
  }

  /* ---------- normalise the input ---------- */

  function toInt(x, def) {
    var n = parseInt(x, 10);
    return isFinite(n) ? n : def;
  }

  function normalize(input) {
    var x = input || {};
    var passengers = toInt(x.passengers, 1);
    if (passengers < 1) passengers = 1;
    if (passengers > 9) passengers = 9;
    var ev = x.event === "cancel" || x.event === "denied" || x.event === "refund" ? x.event : "delay";
    var delayMin = Math.max(0, toInt(x.delayMin, 0));
    if (delayMin > 60 * 72) delayMin = 60 * 72;
    var notice = toInt(x.noticeDays, 3);
    if (notice < 0) notice = 0; if (notice > 60) notice = 60;
    var early = Math.max(0, toInt(x.earlyMin, 0));
    var kmOverride = Number(x.distanceKm);
    var useOverride = isFinite(kmOverride) && kmOverride > 0;
    var km = useOverride ? kmOverride : distanceKm(x.from, x.to);
    return {
      from: cleanCode(x.from), to: cleanCode(x.to),
      carrier: x.carrier === "uk" ? "uk" : x.carrier === "eu" ? "eu" : "other",
      event: ev,
      delayMin: delayMin,
      noticeDays: notice,
      rebooked: !!x.rebooked,
      earlyMin: early,
      reason: REASON_BY_ID[x.reason] ? x.reason : "other",
      passengers: passengers,
      carrierSize: x.carrierSize === "small" ? "small" : "large",
      volunteer: !!x.volunteer,
      distanceKm: km,
      distanceOverride: useOverride,
      flightNo: str(x.flightNo).slice(0, 24).trim(),
      booking: str(x.booking).slice(0, 24).trim(),
      date: str(x.date).slice(0, 24).trim(),
      name: str(x.name).slice(0, 80).trim(),
      payout: str(x.payout).slice(0, 120).trim()
    };
  }

  /* ---------- the main assessment ---------- */

  function assess(input) {
    var i = normalize(input);
    var o = lookup(i.from), d = lookup(i.to);
    if (!o || !d) return { ok: false, error: "airports" };
    if (!(i.distanceKm > 0)) return { ok: false, error: "distance" };

    var regimes = regimesFor(i.from, i.to, i.carrier);
    var comp = [];
    if (regimes.indexOf("EU") !== -1) comp.push(assessEU(i, "EU"));
    if (regimes.indexOf("UK") !== -1) comp.push(assessEU(i, "UK"));
    if (regimes.indexOf("CA") !== -1) comp.push(assessCA(i));
    var us = regimes.indexOf("US") !== -1 ? assessUS(i) : null;

    // The headline is the compensation rule that pays the most; if none pays,
    // the first applicable rule (or the US refund right) explains why.
    var primary = null;
    for (var k = 0; k < comp.length; k++) {
      if (comp[k].perPassenger > 0) { primary = comp[k]; break; }
    }
    if (!primary) primary = comp.length ? comp[0] : null;

    var others = [];
    for (var j = 0; j < comp.length; j++) if (comp[j] !== primary) others.push(comp[j]);

    var result = {
      ok: true,
      input: i,
      from: o, to: d,
      distanceKm: Math.round(i.distanceKm * 10) / 10,
      band: bandFor(i.distanceKm),
      regimes: regimes,
      reason: reasonById(i.reason),
      primary: primary,
      others: others,
      us: us,
      currency: primary ? primary.currency : (us ? "USD" : null)
    };

    if (!primary && us) {
      result.mode = "US";
    } else if (primary) {
      result.mode = primary.regime;
    } else if (us) {
      result.mode = "US";
    } else {
      result.mode = "NONE";
    }
    return result;
  }

  /* ---------- the letters ---------- */

  function dateLabel(s) {
    var t = str(s).trim();
    if (!t) return "[date]";
    return t;
  }

  function hhmm(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return h + " h " + (m < 10 ? "0" + m : m) + " min";
  }

  function routeLine(i) {
    var o = lookup(i.from), d = lookup(i.to);
    var a = o ? o.city + " (" + o.code + ")" : i.from;
    var b = d ? d.city + " (" + d.code + ")" : i.to;
    return a + " to " + b;
  }

  function flightLine(i) {
    var parts = [];
    if (i.flightNo) parts.push("flight " + i.flightNo);
    if (i.date) parts.push("on " + i.date);
    return parts.join(" ");
  }

  function reasonSentence(i) {
    var r = reasonById(i.reason);
    if (i.reason === "none") return "No reason for the disruption was given.";
    return "The airline's stated reason was: " + r.en.toLowerCase() + ".";
  }

  function claimLetter(input, result, opts) {
    var i = result && result.input ? result.input : normalize(input);
    var res = result || assess(input);
    if (!res.ok) return "";
    var p = res.primary, us = res.us;
    var lines = [];
    var name = i.name || "[your name]";
    var fl = flightLine(i) || "flight [number] on [date]";
    var route = routeLine(i);
    var ref = i.booking || "[booking reference]";
    var pay = i.payout || "[payment details or IBAN]";
    var n = i.passengers;

    if (res.mode === "EU" || res.mode === "UK") {
      var R = REGIMES[p.regime];
      lines.push("Subject: Claim for compensation under " + R.law + ", " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear " + "[airline] Customer Relations,");
      lines.push("");
      lines.push("I was booked on " + fl + " from " + route + " (booking reference " + ref + ").");
      lines.push(reasonSentence(i));
      lines.push("I arrived at my final destination " + hhmm(i.delayMin) + " after the scheduled arrival time. The great-circle distance of the journey is " + Math.round(res.distanceKm) + " km.");
      lines.push("");
      if (p.perPassenger > 0) {
        lines.push("Under " + p.article + " of " + R.law + ", I claim " + formatMoney(p.perPassenger, R.currency) + " per passenger for " + n + (n === 1 ? " passenger" : " passengers") + ", a total of " + formatMoney(p.total, R.currency) + ".");
        if (p.status === "half") lines.push("This is the reduced amount that applies where a re-routed flight arrives inside the window in Article 7(2).");
      } else if (p.status === "extraordinary") {
        lines.push("I do not accept that the reason given amounts to \"extraordinary circumstances\" within the meaning of Article 5(3) of " + R.law + ". The burden of proving that the cause was extraordinary, and that you took all reasonable measures to avoid the delay, rests on the airline (C-549/07 Wallentin-Hermann). Please send me the evidence you rely on with your reply. If you cannot show both, compensation of " + formatMoney(R.amounts[res.band], R.currency) + " per passenger is due under Article 7(1).");
      } else if (p.status === "no_delay") {
        lines.push("With an arrival delay of " + hhmm(i.delayMin) + " the fixed compensation threshold of three hours is not met. I write to ask for the assistance due under Articles 8 and 9: meals and refreshments, two calls or emails, and hotel accommodation if the delay requires an overnight stay.");
      } else if (p.status === "no_notice") {
        lines.push("As I was told of the cancellation more than 14 days before departure, I understand the fixed compensation under Article 7 is not due. I write to confirm the refund of the full ticket price under Article 8(1)(a) together with the assistance under Article 9.");
      } else if (p.status === "no_reroute") {
        lines.push("I was re-routed and arrived inside the window in Article 5(1)(c)(iii), so I understand the fixed compensation is not due. I write to confirm the assistance under Article 9 for the time I waited.");
      } else if (p.status === "volunteer") {
        lines.push("I volunteered to give up my seat, so I am not claiming the fixed compensation under Article 7. This letter asks only for the written terms we agreed.");
      }
      if (i.reason === "technical" || i.reason === "crew" || i.reason === "strike_airline" || i.reason === "schema") {
        lines.push("");
        lines.push("For completeness: " + res.reason.note + " (" + res.reason.case + ")");
      } else if (res.reason.eu === "maybe" && p.perPassenger > 0) {
        lines.push("");
        lines.push("The reason you gave (" + res.reason.en.toLowerCase() + ") is not automatically an extraordinary circumstance. You must prove the cause was outside your control and that you took all reasonable measures (" + res.reason.case + ").");
      }
      lines.push("");
      lines.push("Please pay " + formatMoney(p.total || p.perPassenger, R.currency) + " within 14 days to " + pay + ", or reply in writing setting out the reasons for any refusal and the evidence on which you rely.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
      lines.push("Booking reference: " + ref);
    } else if (res.mode === "CA") {
      lines.push("Subject: Request for compensation under the Air Passenger Protection Regulations, " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear [airline] Customer Relations,");
      lines.push("");
      lines.push("I was booked on " + fl + " from " + route + " (booking reference " + ref + ").");
      lines.push(reasonSentence(i));
      lines.push("I arrived at my final destination " + hhmm(i.delayMin) + " after the scheduled arrival time.");
      lines.push("");
      if (p.perPassenger > 0) {
        lines.push("Under " + p.article + " of the Air Passenger Protection Regulations (SOR/2019-150), I request " + formatMoney(p.perPassenger, "CAD") + " per passenger for " + n + (n === 1 ? " passenger" : " passengers") + ", a total of " + formatMoney(p.total, "CAD") + ". The disruption was within the carrier's control and was not required for safety.");
        lines.push("The Regulations require you to pay the compensation or give me a written explanation within 30 days (s. 19(4)). I reserve the right to file a complaint with the Canadian Transportation Agency if I do not receive a satisfactory answer.");
      } else if (p.status === "no_control") {
        lines.push("I understand that where a disruption is outside the carrier's control, or required for safety, the fixed compensation does not apply. I am asking for the alternate travel arrangements or refund that the Regulations still require, and for the written reasons you relied on.");
      } else if (p.status === "no_delay") {
        lines.push("With an arrival delay under three hours the minimum compensation in s. 19(1) does not apply. I am asking for the assistance and the alternate travel arrangements that the Regulations require for a delay of this length.");
      } else if (p.status === "no_notice") {
        lines.push("As I was told of the cancellation more than 14 days before departure, I understand the fixed compensation does not apply. I am asking to confirm the alternate travel arrangements or the refund.");
      } else if (p.status === "volunteer") {
        lines.push("I volunteered to give up my seat. This letter asks only for the written confirmation of the arrangements we agreed.");
      }
      lines.push("");
      lines.push("Please pay " + formatMoney(p.total || p.perPassenger, "CAD") + " within 30 days to " + pay + ", or explain in writing why the compensation is not payable.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
    } else if (res.mode === "US") {
      var u = us || p;
      lines.push("Subject: " + (u.status === "refund" ? "Refund request under 14 CFR Part 260" : "Claim for involuntary denied boarding compensation under 14 CFR Part 250") + ", " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear [airline] Customer Relations,");
      lines.push("");
      lines.push("I was booked on " + fl + " from " + route + " (booking reference " + ref + ").");
      lines.push(reasonSentence(i));
      if (u.status === "refund") {
        lines.push("I chose not to accept the cancelled flight or the alternative offered and I request a full refund of the fare, taxes and ancillary fees I paid for the flight, under 14 CFR 260.6.");
        lines.push("The airline must issue the refund automatically and promptly: within 7 business days for a credit card purchase and within 20 calendar days for any other form of payment (14 CFR 260.2, 260.6). A voucher is an alternative only if I accept it in writing, and any voucher must be valid for at least five years.");
      } else if (u.status === "denied_cap") {
        lines.push("I was denied boarding involuntarily on an oversold flight. I did not volunteer, and the alternative you offered would have reached my destination after the window in 14 CFR 250.5.");
        lines.push("I claim compensation under 14 CFR 250.5 of " + (u.perPassenger === 2150 ? "400% of my fare or US$2,150, whichever is less" : "200% of my fare or US$1,075, whichever is less") + ".");
      } else {
        lines.push("I was denied boarding involuntarily. I claim the compensation due under 14 CFR 250.5 and the written statement of the denied boarding compensation policy you are required to give me.");
      }
      lines.push("");
      lines.push("Please reply within 14 days to " + pay + ".");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
    } else {
      lines.push("Subject: Claim for the disruption to " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear [airline] Customer Relations,");
      lines.push("");
      lines.push("I was booked on " + fl + " from " + route + " (booking reference " + ref + ").");
      lines.push(reasonSentence(i));
      lines.push("I arrived " + hhmm(i.delayMin) + " after the scheduled arrival time.");
      lines.push("");
      lines.push("No fixed compensation scheme applies to this route. I am writing to ask for the airline's own delay policy to be applied and to request the assistance and re-routing you owe me under your conditions of carriage. If this is not resolved I will refer the matter to the consumer protection authority in the country of departure and to my travel insurer.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
    }
    return lines.join("\n");
  }

  function escalationLetter(input, result, opts) {
    var i = result && result.input ? result.input : normalize(input);
    var res = result || assess(input);
    if (!res.ok) return "";
    var p = res.primary, us = res.us;
    var name = i.name || "[your name]";
    var fl = flightLine(i) || "flight [number] on [date]";
    var route = routeLine(i);
    var ref = i.booking || "[booking reference]";
    var lines = [];
    var o = lookup(i.from), d = lookup(i.to);

    if (res.mode === "EU" || res.mode === "UK") {
      var R = REGIMES[p.regime];
      var body = p.regime === "UK"
        ? "the Civil Aviation Authority's Passenger Advice and Complaints Team (PACT), or the airline's Alternative Dispute Resolution (ADR) scheme if it is a member"
        : "the National Enforcement Body for " + (o.region === "EU" ? o.country : d.country) + " (the enforcement body of the country of departure: see the European Commission's list at transport.ec.europa.eu)";
      lines.push("To: " + body);
      lines.push("Subject: Formal complaint against [airline] under " + R.law + ", " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear Sir or Madam,");
      lines.push("");
      lines.push("I complain that [airline] has refused to pay compensation due under " + R.law + " for " + fl + " from " + route + " (" + Math.round(res.distanceKm) + " km).");
      lines.push("I wrote to the airline on [date of claim] and received the reply attached. The airline says: [quote the airline's reason]. I arrived at my final destination " + hhmm(i.delayMin) + " late.");
      lines.push("");
      lines.push("I believe this is an infringement of the Regulation. I ask you to examine the airline's reply, and in particular the evidence it produces for any claim of extraordinary circumstances under Article 5(3) and the measures it took. The burden of proving both rests on the airline.");
      lines.push("");
      lines.push("Attached: booking confirmation, boarding pass, the airline's reply, and the record of the delay.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
      lines.push("Booking reference: " + ref);
      if (p.regime === "UK") {
        lines.push("");
        lines.push("Note: the CAA asks you to give the airline 8 weeks to answer before it takes a complaint, or to use the airline's ADR scheme if it belongs to one.");
      } else {
        lines.push("");
        lines.push("Note: enforcement bodies vary in how long they require the airline to have had to reply (30 days to 8 weeks). The courts in your country remain open; the Regulation sets no limitation period of its own (C-139/11 Cuadrench Moré).");
      }
    } else if (res.mode === "CA") {
      lines.push("To: Canadian Transportation Agency, Air Passenger Complaints");
      lines.push("Subject: Complaint against [airline] under the Air Passenger Protection Regulations, " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear Sir or Madam,");
      lines.push("");
      lines.push("I complained to [airline] on [date] about " + fl + " from " + route + " and have not received the compensation required by the Air Passenger Protection Regulations. I arrived " + hhmm(i.delayMin) + " late.");
      lines.push("I ask the Agency to review the airline's response and the reasons it relied on.");
      lines.push("");
      lines.push("Attached: booking confirmation, boarding pass, the airline's reply and the record of the delay.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
    } else if (res.mode === "US") {
      lines.push("To: U.S. Department of Transportation, Office of Aviation Consumer Protection");
      lines.push("Subject: Complaint against [airline]: " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear Sir or Madam,");
      lines.push("");
      lines.push("I complain that [airline] has not " + (us && us.status === "refund" ? "paid the refund required by 14 CFR Part 260" : "paid the denied boarding compensation required by 14 CFR Part 250") + " for " + fl + " from " + route + ". I wrote to the airline on [date] and received the reply attached.");
      lines.push("I ask the Department to review the airline's conduct.");
      lines.push("");
      lines.push("Attached: booking confirmation, receipt, the airline's reply.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
    } else {
      lines.push("To: the consumer protection authority in the country of departure");
      lines.push("Subject: Complaint about [airline]: " + fl + ", booking " + ref);
      lines.push("");
      lines.push("Dear Sir or Madam,");
      lines.push("");
      lines.push("I complain about the handling of " + fl + " from " + route + ", delayed " + hhmm(i.delayMin) + ", and the airline's refusal to apply its own conditions of carriage. I attach the booking, the boarding pass and the correspondence.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
    }
    return lines.join("\n");
  }

  /* ---------- evidence checklist ---------- */

  var EVIDENCE = [
    { id: "booking", en: "Booking confirmation or e-ticket (shows the route and the scheduled times)", ko: "예약 확인서 또는 전자항공권(노선과 예정 시각이 보이는 것)" },
    { id: "pass", en: "Boarding pass, or the bag tag if the pass is gone", ko: "탑승권, 없으면 수하물 태그" },
    { id: "delay", en: "Proof of the actual arrival time: airline app, airport screen, or flight-tracking record", ko: "실제 도착 시각 기록: 항공사 앱, 공항 안내판 사진, 항공편 추적 기록" },
    { id: "notice", en: "The cancellation or delay notice: email, SMS or push message with its time stamp", ko: "결항·지연 안내: 시각이 남은 메일, 문자, 알림" },
    { id: "reason", en: "What the airline said caused it (staff at the desk, the notice, its later reply)", ko: "항공사가 말한 원인(카운터 직원, 안내문, 나중에 온 답변)" },
    { id: "receipts", en: "Receipts for meals, taxi and hotel bought because of the delay", ko: "지연 때문에 산 식사·택시·호텔 영수증" },
    { id: "claim", en: "A dated copy of the claim you sent to the airline", ko: "항공사에 보낸 청구서의 사본과 보낸 날짜" },
    { id: "reply", en: "The airline's reply, including any refusal and the reason it gives", ko: "항공사의 답변, 거절했다면 그 이유까지" }
  ];

  function evidence(lang) {
    var k = lang === "ko" ? "ko" : "en";
    return EVIDENCE.map(function (e) { return { id: e.id, text: e[k] }; });
  }

  /* ---------- worked examples ---------- */

  function examples(lang) {
    var ko = lang === "ko";
    return [
      {
        id: "eu-delay",
        label: ko ? "지연 3시간 10분 · EU" : "Delayed 3 h 10 min · EU",
        input: { from: "CDG", to: "LIS", carrier: "eu", event: "delay", delayMin: 190, reason: "technical", passengers: 1, flightNo: "AF1024", date: "2026-11-14", booking: "K7X2QP" }
      },
      {
        id: "uk-cancel",
        label: ko ? "결항 3일 전 통보 · UK" : "Cancelled 3 days out · UK",
        input: { from: "LHR", to: "JFK", carrier: "uk", event: "cancel", noticeDays: 3, rebooked: true, earlyMin: 0, delayMin: 300, reason: "crew", passengers: 2, flightNo: "BA117", date: "2026-11-21", booking: "M4TR9C" }
      },
      {
        id: "ca-denied",
        label: ko ? "탑승 거절 · 캐나다" : "Denied boarding · Canada",
        input: { from: "YYZ", to: "YVR", carrier: "other", event: "denied", delayMin: 250, rebooked: true, earlyMin: 0, reason: "other", carrierSize: "large", passengers: 1, flightNo: "AC103", date: "2026-11-08", booking: "Q2W8LN" }
      },
      {
        id: "us-refund",
        label: ko ? "결항 환불 · 미국" : "Cancelled, refund · US",
        input: { from: "JFK", to: "LAX", carrier: "other", event: "cancel", noticeDays: 1, rebooked: false, delayMin: 0, reason: "weather", passengers: 1, flightNo: "DL424", date: "2026-11-12", booking: "H6B3ZD" }
      }
    ];
  }

  /* ---------- deadlines, static reference ---------- */

  var DEADLINES = [
    { regime: "EU", claim: "No EU-wide limitation period: national law of the member state decides (C-139/11). Examples: Poland 1 year, the Netherlands 2 years, Germany 3 years, France and Spain 5 years.", reply: "No statutory deadline today; the Commission recommends 2 months. From 23 Oct 2027 the revised rules set 9 months to claim and 30 days for the airline to reply." },
    { regime: "UK", claim: "England and Wales: 6 years (Limitation Act 1980). Scotland: 5 years.", reply: "8 weeks, then the airline's ADR scheme or the CAA's PACT." },
    { regime: "CA", claim: "1 year from the flight to file with the airline (APPR s. 19(3)).", reply: "30 days (s. 19(4))." },
    { regime: "US", claim: "No federal compensation claim. Refunds: automatic, 7 business days for a credit card, 20 calendar days otherwise. Card chargeback: 60 days from the statement (Fair Credit Billing Act).", reply: "DOT complaint; the airline must respond." }
  ];

  return {
    AIRPORTS: AIRPORTS,
    REGIMES: REGIMES,
    REASONS: REASONS,
    CUT_MIN: CUT_MIN,
    EVIDENCE: EVIDENCE,
    DEADLINES: DEADLINES,
    lookup: lookup,
    cleanCode: cleanCode,
    airportList: airportList,
    haversineKm: haversineKm,
    distanceKm: distanceKm,
    bandFor: bandFor,
    regimesFor: regimesFor,
    reasonById: reasonById,
    formatMoney: formatMoney,
    normalize: normalize,
    assess: assess,
    claimLetter: claimLetter,
    escalationLetter: escalationLetter,
    evidence: evidence,
    examples: examples,
    hhmm: hhmm
  };
});
