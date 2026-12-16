/*
 *  De sneeuw op de achtergrond.
 *
 *  Net als prizes.ts en reel.ts is deze module vrij van React: de vlokken
 *  worden hier berekend en de browser zet ze alleen neer. Zo is de
 *  verdeling te testen zonder een browser.
 *
 *  De oude sneeuw was een vast patroon van stippen op de achtergrond. Dat
 *  oogt vlak en herkenbaar. Hier staat elke vlok los: eigen grootte, eigen
 *  snelheid, eigen zwaai en eigen hoeveelheid onscherpte. Samen geven die
 *  vlakken diepte.
 */

/*  Hoe ver een vlok van het scherm af ligt. */
export type SnowDepth = 'far' | 'mid' | 'near' | 'bokeh';

export type SnowFlake = {
  id: number;
  depth: SnowDepth;
  /*  Horizontale plek, in procenten van de schermbreedte. */
  left: number;
  /*  Straal, in pixels. */
  size: number;
  /*  Duur van één val, in seconden. */
  duration: number;
  /*  Startvertraging, in seconden. Negatief: de vlok is al onderweg. */
  delay: number;
  /*  Hoe ver de vlok heen en weer zwaait, in pixels. */
  sway: number;
  /*  Hoe snel de vlok zwaait, in seconden. */
  swayDuration: number;
  /*  Hoe zichtbaar de vlok is, van 0 tot 1. */
  opacity: number;
  /*  Hoe onscherp de vlok is, in pixels. */
  blur: number;
  /*
   *  Hoeveel de vlok verticaal is opgerekt. Een snelle vlok wordt een
   *  streep: dat is de bewegingsonscherpte van de camera.
   */
  stretch: number;
};

type Range = readonly [number, number];

type Layer = {
  size: Range;
  duration: Range;
  opacity: Range;
  blur: Range;
  sway: Range;
  swayDuration: Range;
  /*  Hoeveel de vlok verticaal is opgerekt. */
  stretch: Range;
};

/*
 *  De vier lagen.
 *
 *  Ver weg zijn de vlokken klein, traag en bijna doorzichtig. Dichtbij zijn
 *  ze groot, snel en helder. De bokeh-laag bestaat uit grote, wazige
 *  vlekken: dat is het scherpte-effect van een lens die net buiten focus
 *  staat.
 */
const LAYERS: Record<SnowDepth, Layer> = {
  far: {
    size: [1.4, 3],
    duration: [22, 34],
    opacity: [0.22, 0.45],
    blur: [0.6, 1.2],
    sway: [5, 16],
    swayDuration: [4, 6.5],
    stretch: [1, 1.6]
  },
  mid: {
    size: [3.2, 5.4],
    duration: [13, 21],
    opacity: [0.4, 0.68],
    blur: [0.2, 0.7],
    sway: [9, 26],
    swayDuration: [3, 5],
    stretch: [1.3, 2.2]
  },
  near: {
    size: [6, 10],
    duration: [8.5, 14],
    opacity: [0.65, 0.95],
    blur: [0, 0.3],
    sway: [15, 38],
    swayDuration: [2.4, 4],
    stretch: [1.8, 3.2]
  },
  bokeh: {
    size: [18, 34],
    duration: [16, 26],
    opacity: [0.06, 0.14],
    blur: [5, 10],
    sway: [20, 48],
    swayDuration: [4.5, 7.5],
    stretch: [1.1, 1.4]
  }
};

/*  Hoeveel vlokken er in totaal op het scherm staan. */
export const SNOW_FLAKE_COUNT = 130;

/*  Een waarde tussen de grenzen van een bereik. */
function between(range: Range, random: () => number): number {
  return range[0] + random() * (range[1] - range[0]);
}

/*
 *  Maakt de vlokken voor de sneeuw.
 *
 *  De vlokken worden over de breedte verdeeld, zodat de lucht niet op één
 *  plek vol staat. Binnen elke laag schuift elke vlok een stukje op, dus
 *  de verdeling is gelijkmatig maar niet strak gerasterd.
 */
export function buildSnow(
  count: number = SNOW_FLAKE_COUNT,
  random: () => number = Math.random
): SnowFlake[] {
  const total = Math.max(0, Math.floor(count));
  const flakes: SnowFlake[] = [];
  let id = 0;

  const add = (depth: SnowDepth, amount: number) => {
    const layer = LAYERS[depth];
    const aantal = Math.max(0, Math.floor(amount));

    for (let index = 0; index < aantal; index += 1) {
      const duration = between(layer.duration, random);

      flakes.push({
        id: (id += 1),
        depth,
        left: ((index + random()) / aantal) * 100,
        size: between(layer.size, random),
        duration,
        /*
         *  Een negatieve vertraging zet de vlok meteen ergens halverwege de
         *  val. Zo staat het scherm bij het opstarten al vol in plaats van
         *  leeg te beginnen.
         */
        delay: -random() * duration,
        sway: between(layer.sway, random),
        swayDuration: between(layer.swayDuration, random),
        opacity: between(layer.opacity, random),
        blur: between(layer.blur, random),
        stretch: between(layer.stretch, random)
      });
    }
  };

  const far = Math.round(total * 0.4);
  const mid = Math.round(total * 0.28);
  const near = Math.round(total * 0.22);

  add('far', far);
  add('mid', mid);
  add('near', near);
  add('bokeh', total - far - mid - near);

  return flakes;
}
