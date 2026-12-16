/*
 *  De sneeuw op de achtergrond.
 *
 *  Net als prizes.ts en reel.ts is deze module vrij van React: de vlokken
 *  worden hier berekend en de browser zet ze alleen neer. Zo is de
 *  verdeling te testen zonder een browser.
 *
 *  De eerste versie liet elke vlok recht naar beneden vallen. Dat oogt
 *  mechanisch: alle vlokken zakken in evenwijdige banen. Echte sneeuw
 *  drijft met de wind, tuimelt onderweg en schittert af en toe. Daarom
 *  heeft elke vlok nu een eigen windrichting, een eigen tuimeling en een
 *  eigen tint.
 */

/*  Hoe ver een vlok van het scherm af ligt. */
export type SnowDepth = 'far' | 'mid' | 'near' | 'bokeh';

/*
 *  De kleur van het licht dat de vlok terugkaatst.
 *
 *  Echte sneeuw is niet wit, maar grijs. Hier kiezen we tussen vier
 *  tinten, zodat de lucht niet als een muur van wit oogt.
 */
export type SnowTone = 'white' | 'cream' | 'cool' | 'gold';

export type SnowFlake = {
  id: number;
  depth: SnowDepth;
  tone: SnowTone;
  /*  Schittert de vlok onderweg? */
  sparkle: boolean;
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
  /*
   *  Hoeveel de vlok meedrijft met de wind, in schermhoogtes. Een negatieve
   *  waarde drijft naar links, een positieve naar rechts.
   */
  wind: number;
  /*  Hoeveel graden de vlok tuimelt tijdens de val. */
  spin: number;
  /*  Hoe snel de vlok schittert, in seconden. */
  twinkleDuration: number;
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
  /*  Hoeveel de vlok met de wind meedrijft, in schermhoogtes. */
  wind: Range;
  /*  Hoeveel graden de vlok tuimelt tijdens de val. */
  spin: Range;
  /*  Hoe groot de kans is dat een vlok in deze laag schittert. */
  sparkleChance: number;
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
    stretch: [1, 1.2],
    wind: [-1, 2.5],
    spin: [0, 60],
    sparkleChance: 0.05
  },
  mid: {
    size: [3.2, 5.4],
    duration: [13, 21],
    opacity: [0.4, 0.68],
    blur: [0.2, 0.7],
    sway: [9, 26],
    swayDuration: [3, 5],
    stretch: [1.1, 1.5],
    wind: [-1.5, 4],
    spin: [20, 90],
    sparkleChance: 0.15
  },
  near: {
    size: [6, 10],
    duration: [8.5, 14],
    opacity: [0.65, 0.95],
    blur: [0, 0.3],
    sway: [15, 38],
    swayDuration: [2.4, 4],
    stretch: [1.2, 1.9],
    wind: [-2, 6],
    spin: [40, 160],
    sparkleChance: 0.25
  },
  bokeh: {
    size: [18, 34],
    duration: [16, 26],
    opacity: [0.16, 0.3],
    blur: [5, 10],
    sway: [20, 48],
    swayDuration: [4.5, 7.5],
    stretch: [1.05, 1.2],
    wind: [-3, 8],
    spin: [0, 40],
    sparkleChance: 0
  }
};

/*  Hoeveel vlokken er in totaal op het scherm staan. */
export const SNOW_FLAKE_COUNT = 118;

/*  Een waarde tussen de grenzen van een bereik. */
function between(range: Range, random: () => number): number {
  return range[0] + random() * (range[1] - range[0]);
}

/*
 *  Kiest de tint van een vlok.
 *
 *  De meeste vlokken zijn wit. Een kwart is warm of koel, en de gouden
 *  tint is voor de schitterende vlokken: die vangen het licht van de
 *  kerstlampen.
 */
function pickTone(sparkle: boolean, random: () => number): SnowTone {
  if (sparkle && random() < 0.45) return 'gold';

  const keuze = random();
  if (keuze < 0.68) return 'white';
  if (keuze < 0.86) return 'cream';
  return 'cool';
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
      const sparkle = random() < layer.sparkleChance;

      flakes.push({
        id: (id += 1),
        depth,
        tone: pickTone(sparkle, random),
        sparkle,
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
        stretch: between(layer.stretch, random),
        /*
     *  De wind is een kleine verplaatsing over de hele val. Wordt hij te
     *  groot, dan drijft de vlok het scherm uit en oogt de sneeuw als regen.
     */
    wind: between(layer.wind, random),
        spin: between(layer.spin, random),
        twinkleDuration: 1.8 + random() * 2.6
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
