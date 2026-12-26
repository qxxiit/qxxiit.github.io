export const glyphs={
 search:'M17 10.5a6.7 6.7 0 1 1-13.4 0 6.7 6.7 0 0 1 13.4 0ZM15.6 15.6 21 21',
 moon:'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 arrow:'M5 12h14m-6-6 6 6-6 6',out:'M5 19 19 5M6 5h13v13',
 instagram:'M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17.5 6.5v.2',
 youtube:'M6 5h12q4 0 4 5v4q0 5-4 5H6q-4 0-4-5v-4q0-5 4-5M10 9l5 3-5 3Z',
 github:'M9 21v-3c0-1 .2-1.7.8-2C6 15.6 4 14 4 10c0-1.4.5-2.6 1.4-3.5C5 5.4 5 4 5.5 3Q7 3 9 4.3q3-.9 6 0Q17 3 18.5 3c.5 1 .5 2.4.1 3.5C19.5 7.4 20 8.6 20 10c0 4-2 5.6-5.8 6 .6.4.8 1.1.8 2v3M9 19c-4 1-4-3-6-3',
 pen:'m4 16 12-12q2-2 4 0t0 4L8 20l-5 1ZM14 6l4 4',
 menu:'M3 6h18M3 12h18M3 18h18',
 mail:'M3 5h18v14H3ZM3 6l9 7 9-7',
 play:'M7 4v16l13-8Z',close:'M5 5l14 14m0-14L5 19'}
export const icon=(id,size=19)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${glyphs[id]}"/></svg>`
