// A made-up archive the size of Salon's, answering its API in the page: no request leaves. Every article is invented,
// titled by its day and its place in it ("1996-12-13, 1 of 7"), so a wrong page shows. Only POINTS are real: the days on 28
// pages of the archive (Salon.PAGES), which this one passes through; between them its days are uneven, one article or so
// on Sundays, none at Christmas. `asked` lists the pages asked for, `down` fails them, `moved` puts that many pages of
// newer articles before the others.
() => {
  const TOTAL = 259777;
  const DAY = 864e5;
  // [page, its newest day, its oldest when another].
  // prettier-ignore
  const POINTS = [
    [6850, '2017-12-16'], [6922, '2017-11-25'], [7106, '2017-10-04'],
    [7523, '2017-06-22'], [7558, '2017-06-13'], [7638, '2017-05-24'],
    [7817, '2017-04-11', '2017-04-10'], [8263, '2016-12-16'], [8353, '2016-11-20'],
    [8590, '2016-09-18'], [9258, '2016-03-25', '2016-03-24'], [11205, '2014-12-03'],
    [18699, '2010-05-28'], [20728, '2008-01-06', '2008-01-05'], [20788, '2007-12-03'],
    [21102, '2007-06-27'], [21284, '2007-03-30'], [21412, '2007-01-30', '2007-01-29'],
    [21455, '2007-01-09'], [24673, '2000-08-26', '2000-08-25'], [25585, '1998-11-17', '1998-11-13'],
    [25749, '1998-01-09', '1998-01-07'], [25798, '1997-09-26', '1997-09-24'], [25831, '1997-07-02', '1997-07-01'],
    [25855, '1997-04-30', '1997-04-27'], [25876, '1997-03-07', '1997-03-06'], [25887, '1997-02-04', '1997-01-29'],
    [25892, '1997-01-16', '1997-01-13'],
  ];
  // [place in the archive, day]: its first and last articles, and each point's.
  const marks = [
    [0, '2026-11-05'],
    ...POINTS.flatMap(([page, newest, oldest = newest]) => [
      [(page - 1) * 10, newest],
      [page * 10 - 1, oldest],
    ]),
    // A few articles before the launch.
    [TOTAL - 20, '1995-11-20'],
    [TOTAL - 1, '1995-06-01'],
  ].map(([at, day]) => [at, Date.parse(day)]);
  const weight = (d) => {
    const day = new Date(d);
    if (day.getUTCMonth() === 11 && day.getUTCDate() === 25) return 0;
    return (day.getUTCDay() === 0 ? 0.05 : 1) * (0.7 + 0.6 * Math.abs(Math.sin((d / DAY) * 1.7)));
  };
  const at = [];
  marks.forEach(([to, last], i) => {
    if (i) {
      // Between two marks, the days from one to the other, each its share.
      const [from, first] = marks[i - 1];
      const days = [];
      for (let d = first; d >= last; d -= DAY) days.push([d, weight(d)]);
      const sum = days.reduce((a, [, w]) => a + w, 0) || 1;
      let done = 0;
      let k = 0;
      for (let n = from + 1; n < to; n++) {
        while (k < days.length - 1 && ((n - from) / (to - from)) * sum > done + days[k][1]) done += days[k++][1];
        at.push(days[k][0]);
      }
    }
    at.push(last);
  });
  const counts = new Map();
  for (const d of at) counts.set(d, (counts.get(d) ?? 0) + 1);
  let place = 0;
  const posts = at.map((d, i) => {
    place = at[i - 1] === d ? place + 1 : 1;
    const day = new Date(d).toISOString().slice(0, 10);
    return { day, title: `${day}, ${place} of ${counts.get(d)}` };
  });

  window.asked = [];
  window.down = false;
  window.moved = 0;
  window.madeUp = posts;
  window.fetch = async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    window.asked.push(page);
    if (window.down) return new Response('', { status: 503 });
    const newer = Array(10).fill({ day: '2026-11-05', title: 'Newer' });
    const from = (page - window.moved - 1) * 10;
    const found = (from < 0 ? newer : posts.slice(from, from + 10)).map(({ day, title }, i) => ({
      date: `${day}T20:00:00`,
      link: `https://www.salon.com/${day.replaceAll('-', '/')}/made_up_${page}_${i}/`,
      title: { rendered: title },
      excerpt: { rendered: '<p>Made up.</p>' },
      yoast_head_json: { author: 'Ada Example' },
    }));
    if (!found.length) return new Response('{}', { status: 400 });
    return new Response(JSON.stringify(found), { headers: { 'X-WP-TotalPages': String(Math.ceil(TOTAL / 10) + window.moved) } });
  };
};
