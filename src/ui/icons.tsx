// Jedan skup znakova za komande: mreža 24, linija 1,4, bez ispune. Motivi su iz tehničkog crteža.
const I = {
  voda: 'M6 7h12v10H6zM3 5h3v14H3zM18 5h3v14h-3zM8.500 12h6.500M13 9.800l2.200 2.200-2.200 2.200',
  tok: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  vod: 'M3 8h15M15 5l3 3-3 3M21 16H6M9 13l-3 3 3 3',
  temp: 'M10 4a2 2 0 0 1 4 0v9.500a4 4 0 1 1-4 0zM12 9v8M17 5h4M17 9h3M17 13h4',
  brzina: 'M4 18a9 9 0 1 1 16 0M12 14l4.500-5M4.500 11l2 .7M12 5v2M19.500 11l-2 .7',
  pad: 'M4 4v16h16M4 7h5l4 6h3l3 4',
  prikaz: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9',
  puni: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9M14 12.500v6M16 11.500v6M18 10.500v6',
  rendgen: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM9 10h6v5H9zM12 10v5',
  zicani: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9M12 3v9M4 16.500l8-4.500 8 4.500',
  instalacija: 'M4 4v16M4 7h4M4 17h4M8 5h12v14H8zM12 5v14M16 5v14',
  rez: 'M5 21V8l7-4 7 4v13zM2 13h3M8 13h2M14 13h2M19 13h3M2 13l2-2M2 13l2 2M22 13l-2-2M22 13l-2 2',
  uzduzno: 'M4 20V7l8-4 8 4v13zM4 13h16', poprecno: 'M4 20V7l8-4 8 4v13zM12 3v17', vodoravno: 'M3 14l9-4 9 4-9 4zM3 9l9-4 9 4',
  okreni: 'M7 4L3 8l4 4M3 8h18M17 12l4 4-4 4M21 16H3',
  cijevi: 'M3 9h18M3 15h18M12 2v4M12 10.500v3M12 18v4M6 9v6',
  razdvoji: 'M8 4h12v4H8zM8 10h12v4H8zM8 16h12v4H8zM4 5v14M4 5L2.500 7M4 5l1.500 2M4 19l-1.500-2M4 19l1.500-2',
  povrsina: 'M6 3v18h6V3zM15 7c2-1 3 1 5 0M15 12c2-1 3 1 5 0M15 17c2-1 3 1 5 0',
  gubici: 'M8 4v16M4 4v16M11 12h10M17 8l4 4-4 4', prostorije: 'M3 4h18v16H3zM12 4v7M12 15v5M3 12h9', izolacija: 'M4 3v18M20 3v18M4 6l16 4L4 14l16 4',
  prije: 'M12 3a9 9 0 1 1-8.500 6M3 4v5h5M12 8v5l3 2', put: 'M4 19a2 2 0 1 0 .1 0M20 5a2 2 0 1 0 .1 0M6 19h8a3 3 0 0 0 0-7h-4a3 3 0 0 1 0-6h8',
  pogled: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5M9 12h6M12 9v6', home: 'M4 11l8-7 8 7M6 9.500V20h12V9.500',
  jug: 'M5 8h14v9H5zM12 22v-3M10 20.500l2-2 2 2', sjever: 'M5 7h14v9H5zM12 2v3M10 3.500l2 2 2-2', istok: 'M4 6h13v12H4zM22 12h-3M20.500 10l-2 2 2 2', zapad: 'M7 6h13v12H7zM2 12h3M3.500 10l2 2-2 2',
  odozgo: 'M4 7h16v10H4zM12 7v10M4 12h16', cilj: 'M12 5a7 7 0 1 0 .1 0M12 2v5M12 17v5M2 12h5M17 12h5', nazad: 'M9 6L4 11l5 5M4 11h10a6 6 0 0 1 6 6v2', sacuvaj: 'M6 3h12v18l-6-4-6 4z',
  ventil: 'M4 8v10l16-10v10zM12 13V5M8 5h8', balans: 'M12 4v16M6 20h12M4 8h16M4 8l-2 6h5zM20 8l-3 6h5z', zrak: 'M8 13a4 4 0 1 0 .1 0M16.500 8a2.500 2.500 0 1 0 .1 0M16 16a2 2 0 1 0 .1 0M10 5a1.500 1.500 0 1 0 .1 0',
  udi: 'M3 6h12M3 18h12M3 12h15M14 8l4 4-4 4', radijator: 'M4 6h16v12H4zM8 6v12M12 6v12M16 6v12M6 18v3M18 18v3', kriva: 'M4 4v16h16M5 7c5 1 8 8 14 9', pumpa: 'M12 4a8 8 0 1 0 .1 0M8 16V8l9 4z',
  podstanica: 'M5 4h14v16H5zM5 20L19 4M2 8h3M2 16h3M19 8h3M19 16h3', slojevi: 'M4 4h3v16H4zM7 4h7v16H7zM14 4h4v16h-4zM7 8l7 4M7 14l7 4', prozor: 'M4 3h16v18H4zM12 3v18M4 12h16', kvar: 'M12 4l9 16H3zM12 10v5M12 17v1',
  trazi: 'M10.500 4a6.500 6.500 0 1 0 .1 0M15.500 15.500L21 21',
} as const;
export type IconName = keyof typeof I;

export function Icon({ n, size = 22 }: { n: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" className="flex-none" aria-hidden><path d={I[n]} /></svg>;
}
