// `today('2026-12-13')`: the day the widget takes for today, from then on, and goes to as it does when a new day begins. The
// day itself is told to it only once: nothing is asked for another.
() => {
  window.today = (date) => {
    const { localDay, framed } = Salon;
    const comeBack = () => window.dispatchEvent(new Event('focus'));
    Salon.thisDay = (years = Salon.YEARS) => Salon.move(date, -years);
    Salon.localDay = () => 'another day';
    Salon.framed = false;
    comeBack();
    Object.assign(Salon, { localDay, framed });
    comeBack();
  };
};
