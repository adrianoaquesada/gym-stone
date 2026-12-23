/**
 * Fondo de líneas onduladas de la tarjeta de descanso: tres capas (una por color),
 * cada una un SVG que se repite sin cortes en horizontal. El desplazamiento vive en styles.css
 * (sus anchos deben coincidir con los de CAPAS) y el cambio de forma, dentro del propio SVG.
 */

/** [altura media, amplitud 1, ciclos 1, fase 1, amplitud 2, ciclos 2, fase 2] sobre un lienzo de alto 80. */
type Linea = [number, number, number, number, number, number, number];

const ALTO = 80;
const GROSOR = 1;
const GROSORES_EXTRA = [0.6, 1.6, 2];
const PROBABILIDAD_EXTRA = 0.3;
const MAXIMO_EXTRA = 3;
/** Fotogramas de cada ciclo de ondulación; el último repite el primero. */
const PASOS = 6;

const CAPAS: { ancho: number; color: string; lineas: Linea[] }[] = [
    { ancho: 240, color: "#F99624", lineas: [[34, 27, 1, 0, 6, 2, 1.3], [48, 24, 1, 2.2, 6, 3, 0.4], [40, 29, 1, 4.1, 7, 2, 5]] },
    { ancho: 360, color: "#2EC4B6", lineas: [[42, 29, 1, 3.4, 7, 2, 0.2], [32, 21, 2, 1, 8, 3, 2.6], [46, 26, 1, 0.9, 6, 2, 3.7]] },
    { ancho: 480, color: "#9B8CFF", lineas: [[44, 28, 2, 4.4, 8, 1, 1.8], [38, 25, 1, 5.2, 11, 3, 3.9]] },
];

/** Trazo de una línea en un momento del ciclo (0 a 1). */
const trazo = (ancho: number, [base, a1, k1, f1, a2, k2, f2]: Linea, t: number): string => {
    const vuelta = 2 * Math.PI * t;
    const amplitud = a1 * (0.75 + 0.25 * Math.cos(vuelta + f2));
    const puntos: string[] = [];
    for (let x = -10; x <= ancho + 10; x += 10) {
        const giro = 2 * Math.PI * x / ancho;
        const y = base + amplitud * Math.sin(k1 * giro + f1) + a2 * Math.sin(k2 * giro + f2 + vuelta);
        puntos.push(`${x} ${Math.max(2, Math.min(ALTO - 2, y)).toFixed(1)}`);
    }
    return `M${puntos.join("L")}`;
};

/**
 * Valor de `background-image`; unas pocas líneas salen al azar con otro grosor.
 * Con `quieto` las líneas no cambian de forma (preferencia de reducir movimiento).
 */
export const fondoOndas = (quieto = false, azar: () => number = Math.random): string => {
    let extras = 0, numero = 0;
    return CAPAS.map(({ ancho, color, lineas }) => {
        const trazos = lineas.map((linea) => {
            let grosor = GROSOR;
            if (extras < MAXIMO_EXTRA && azar() < PROBABILIDAD_EXTRA) {
                extras++;
                grosor = GROSORES_EXTRA[Math.floor(azar() * GROSORES_EXTRA.length)] ?? GROSOR;
            }
            // Cada línea tiene su propio ritmo para que no ondulen todas a la vez.
            const duracion = 4 + (numero++ * 1.3) % 4;
            const animacion = quieto ? "" : `<animate attributeName="d" dur="${duracion.toFixed(1)}s" repeatCount="indefinite" values="`
                + Array.from({ length: PASOS + 1 }, (_, paso) => trazo(ancho, linea, (paso % PASOS) / PASOS)).join(";")
                + `"/>`;
            return `<path d="${trazo(ancho, linea, 0)}" stroke-width="${grosor}" vector-effect="non-scaling-stroke">${animacion}</path>`;
        }).join("");
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${ALTO}" viewBox="0 0 ${ancho} ${ALTO}" preserveAspectRatio="none">`
            + `<g fill="none" stroke="${color}" stroke-opacity=".55">${trazos}</g></svg>`;
        return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }).join(",");
};
