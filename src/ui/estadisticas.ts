import { CONFIG } from "../config";
import {
    adherencia, esLibre, ejerciciosConDatos, historialEjercicio, leerIndice, leerMedidas, leerRutina,
    nombreDia, progresionGlobal, programados, resumenLibre, semanaActual, semanasTotales, segundosSesion,
    serieConDatos, sesionesEn, totalSeries, ultimaMedida, volumenSesion,
    type EntradaHistorial, type ProgresionEjercicioGlobal,
} from "../datos";
import { decimal, dos, esFechaValida, fechaLegible, hoy, msgError, nombreMes, tsDe } from "../util";
import { pesoActual, pesoMostrar, pesoTexto, tallaTexto } from "../unidades";
import type { LecturaNota, MedidasDatos, Rutina, Sesion, TipoEjercicio } from "../tipos";
import { btn, el } from "./componentes";
import { grafica } from "./grafica";

type SubPestana = "resumen" | "ejercicios" | "cuerpo";
type Periodo = "todo" | "4s" | "3m" | "hoy" | "fechas";

interface Filtros {
    periodo: Periodo;
    desde: string;
    hasta: string;
    rutina: string;
    dia: string;
}

interface Vista {
    pestana: SubPestana;
    filtros: Filtros;
    ejercicio: string | null;
}

const filtrosVacios = (): Filtros => ({ periodo: "todo", desde: "", hasta: "", rutina: "", dia: "" });

const vistaGlobal: Vista = { pestana: "resumen", filtros: filtrosVacios(), ejercicio: null };
let vistaRutina: Vista & { rutinaId: string } = {
    pestana: "resumen", filtros: filtrosVacios(), ejercicio: null, rutinaId: "",
};

const TODOS = "todos";

const tiempoTexto = (seg: number): string => {
    const s = Math.max(0, Math.round(seg));
    if (s < 60) return `${s} s`;
    const m = Math.floor(s / 60), r = s % 60;
    return r ? `${m} min ${r} s` : `${m} min`;
};

const tiempoCorto = (seg: number): string => {
    if (seg < 600) return tiempoTexto(seg);
    if (seg < 3600) return `${Math.round(seg / 60)} min`;
    const h = Math.floor(seg / 3600), m = Math.round((seg % 3600) / 60);
    return m ? `${h} h ${m}` : `${h} h`;
};

/** Volumen en formato breve: toneladas (o miles de libras) a partir de mil. */
const volumenCorto = (kg: number): string => {
    const v = pesoMostrar(kg) ?? 0;
    if (v < 1000) return pesoTexto(kg);
    return `${decimal(v / 1000, 1)} ${pesoActual() === "kg" ? "t" : "mil " + pesoActual()}`;
};

const fechaDe = (d: Date): string => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

const sumarDias = (fecha: string, dias: number): string => {
    const d = new Date(tsDe(fecha));
    return fechaDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias));
};

const lunesDe = (fecha: string): string => sumarDias(fecha, -((new Date(tsDe(fecha)).getDay() + 6) % 7));

const diaMes = (fecha: string): string => `${fecha.slice(8)}/${fecha.slice(5, 7)}`;

const rangoDe = (f: Filtros): { desde: string; hasta: string } => {
    if (f.periodo === "hoy") return { desde: hoy(), hasta: hoy() };
    if (f.periodo === "4s") return { desde: sumarDias(hoy(), -27), hasta: "" };
    if (f.periodo === "3m") return { desde: sumarDias(hoy(), -90), hasta: "" };
    if (f.periodo === "fechas") return { desde: f.desde, hasta: f.hasta };
    return { desde: "", hasta: "" };
};

const enRango = (fecha: string, f: Filtros): boolean => {
    const { desde, hasta } = rangoDe(f);
    return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
};

/* ---------- Piezas ---------- */

const tarjeta = (raiz: HTMLElement, titulo?: string, nota?: string): HTMLDivElement => {
    const t = el("div", "gym-tarjeta gym-est-tarjeta");
    if (titulo) {
        const cab = el("div", "gym-est-cab");
        cab.appendChild(el("div", "gym-est-titulo", titulo));
        if (nota) cab.appendChild(el("div", "gym-est-nota", nota));
        t.appendChild(cab);
    }
    raiz.appendChild(t);
    return t;
};

type Tono = "naranja" | "azul" | "verde" | "violeta";

const cifras = (raiz: HTMLElement, columnas: 2 | 3, datos: [string, string, Tono, string?][]): void => {
    const rejilla = el("div", `gym-est-cifras col-${columnas}`);
    for (const [etiqueta, valor, tono, extra] of datos) {
        const c = el("div", `gym-tarjeta gym-est-cifra ${tono}`);
        c.append(el("div", "gym-est-cifra-k", etiqueta), el("div", "gym-est-cifra-v", valor));
        if (extra) c.appendChild(el("div", "gym-est-cifra-extra", extra));
        rejilla.appendChild(c);
    }
    raiz.appendChild(rejilla);
};

const anillo = (pct: number, grande: string, pequeno: string, tono: "naranja" | "verde"): SVGSVGElement => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = activeDocument.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 80 80");
    svg.setAttribute("class", `gym-anillo-rutina gym-est-anillo ${tono}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${grande} ${pequeno}`);
    const avance = Math.max(0, Math.min(100, pct));
    for (const clase of avance > 0 ? ["fondo", "avance"] : ["fondo"]) {
        const c = activeDocument.createElementNS(ns, "circle");
        for (const [k, v] of Object.entries({ cx: "40", cy: "40", r: "34", class: clase })) c.setAttribute(k, v);
        if (clase === "avance") {
            c.setAttribute("pathLength", "100");
            c.setAttribute("stroke-dasharray", `${avance} 100`);
        }
        svg.appendChild(c);
    }
    for (const [y, clase, texto] of [["42", "grande", grande], ["55", "pequeno", pequeno]]) {
        const t = activeDocument.createElementNS(ns, "text");
        t.setAttribute("x", "40");
        t.setAttribute("y", y);
        t.setAttribute("class", clase);
        t.textContent = texto;
        svg.appendChild(t);
    }
    return svg;
};

const destacado = (raiz: HTMLElement, grafico: SVGSVGElement, datos: [string, string, string?][]): void => {
    const caja = tarjeta(raiz);
    caja.classList.add("gym-resumen-rutina");
    caja.appendChild(grafico);
    const lista = el("div", "gym-est-datos");
    for (const [k, v, tono] of datos) {
        const fila = el("div", "gym-dato");
        fila.append(el("span", "gym-dato-k", k), el("span", "gym-dato-v" + (tono ? " gym-est-" + tono : ""), v));
        lista.appendChild(fila);
    }
    caja.appendChild(lista);
};

const chip = (texto: string, activo: boolean, alPulsar: () => void): HTMLButtonElement => {
    const b = btn(texto, "gym-est-chip", alPulsar);
    b.setAttribute("aria-pressed", String(activo));
    return b;
};

const barras = (
    raiz: HTMLElement, titulo: string, nota: string, tono: "naranja" | "azul",
    datos: { valor: number; texto: string; pie: string; detalle: string }[],
): void => {
    const ultimas = datos.slice(-7);
    if (!ultimas.length) return;
    const caja = tarjeta(raiz, titulo, nota);
    const maximo = Math.max(...ultimas.map(d => d.valor), 1e-9);
    const rejilla = el("div", `gym-est-barras ${tono}`);
    ultimas.forEach((d, i) => {
        const columna = el("div", "gym-est-columna" + (i === ultimas.length - 1 ? " ultima" : ""));
        columna.title = d.detalle;
        columna.setAttribute("aria-label", d.detalle);
        const barra = el("div", "gym-est-barra");
        barra.style.height = `${Math.max(3, Math.round(d.valor / maximo * 84))}px`;
        columna.append(el("span", "gym-est-barra-v", d.texto), barra, el("span", "gym-est-barra-k", d.pie));
        rejilla.appendChild(columna);
    });
    caja.appendChild(rejilla);
};

/** Pestañas internas Resumen · Ejercicios · Cuerpo. Solo se repinta el panel. */
const subPestanas = (
    raiz: HTMLElement, vista: Vista, paneles: Record<SubPestana, (panel: HTMLElement) => void>,
): void => {
    const barra = el("div", "gym-est-segmentos");
    const panel = el("div", "gym-est-panel");
    const botones: [SubPestana, HTMLButtonElement][] = [];
    const pintar = (): void => {
        for (const [clave, b] of botones) b.setAttribute("aria-pressed", String(clave === vista.pestana));
        panel.empty();
        paneles[vista.pestana](panel);
    };
    const nombres: [SubPestana, string][] = [["resumen", "Resumen"], ["ejercicios", "Ejercicios"], ["cuerpo", "Cuerpo"]];
    for (const [clave, nombre] of nombres) {
        const b = btn(nombre, "gym-est-segmento", () => { vista.pestana = clave; pintar(); });
        botones.push([clave, b]);
        barra.appendChild(b);
    }
    raiz.append(barra, panel);
    pintar();
};

const camposFechas = (raiz: HTMLElement, f: Filtros, alCambiar: () => void): void => {
    if (f.periodo !== "fechas") return;
    const fila = el("div", "gym-est-fechas");
    for (const [titulo, clave] of [["Desde", "desde"], ["Hasta", "hasta"]] as const) {
        const campo = el("label");
        const entrada = el("input");
        entrada.type = "date";
        entrada.value = f[clave];
        entrada.onchange = () => { f[clave] = entrada.value; alCambiar(); };
        campo.append(el("span", "gym-et", titulo), entrada);
        fila.appendChild(campo);
    }
    raiz.appendChild(fila);
};

const chipsPeriodo = (
    raiz: HTMLElement, f: Filtros, opciones: [Periodo, string][], alCambiar: () => void,
    antes?: HTMLElement,
): void => {
    const fila = el("div", "gym-est-chips");
    if (antes) fila.appendChild(antes);
    for (const [periodo, texto] of opciones) {
        fila.appendChild(chip(texto, f.periodo === periodo, () => {
            f.periodo = f.periodo === periodo ? "todo" : periodo;
            alCambiar();
        }));
    }
    raiz.appendChild(fila);
    camposFechas(raiz, f, alCambiar);
};

/* ---------- Resumen ---------- */

interface RegistroSesion {
    rutina: Rutina;
    sesion: Sesion;
}

const registrosDe = (rutinas: Rutina[]): RegistroSesion[] => rutinas
    .flatMap(rutina => (rutina.sesiones ?? [])
        .filter(s => !s.enCurso && esFechaValida(s.fecha))
        .map(sesion => ({ rutina, sesion })))
    .sort((a, b) => a.sesion.fecha.localeCompare(b.sesion.fecha));

const bloquesSesiones = (
    raiz: HTMLElement, registros: RegistroSesion[], nombreSesion: (r: RegistroSesion) => string,
): void => {
    const volumen = registros.reduce((t, r) => t + volumenSesion(r.sesion), 0);
    const segundos = registros.reduce((t, r) => t + segundosSesion(r.sesion), 0);
    const minutos = registros.map(r => Number(r.sesion.duracionMin)).filter(n => Number.isFinite(n) && n > 0);
    const media = minutos.length ? minutos.reduce((a, b) => a + b, 0) / minutos.length : NaN;

    cifras(raiz, 3, [
        ["Volumen", volumen > 0 ? volumenCorto(volumen) : "–", "azul"],
        ["Tiempo", segundos > 0 ? tiempoCorto(segundos) : "–", "naranja"],
        ["Media", Number.isFinite(media) ? `${Math.round(media)} min` : "–", "verde"],
    ]);

    if (volumen > 0) {
        barras(raiz, "Volumen por sesión", "últimas 7 · solo peso", "naranja",
            registros.filter(r => volumenSesion(r.sesion) > 0).map(r => {
                const kg = volumenSesion(r.sesion);
                const v = pesoMostrar(kg) ?? 0;
                return {
                    valor: v,
                    texto: v >= 1000 ? decimal(v / 1000, 1) + "k" : decimal(v, 0),
                    pie: r.sesion.fecha.slice(8),
                    detalle: `${fechaLegible(r.sesion.fecha)}: ${pesoTexto(kg)} · ${nombreSesion(r)}`,
                };
            }));
    }
    if (segundos > 0) {
        barras(raiz, "Tiempo por sesión", "segundos de trabajo", "azul",
            registros.filter(r => segundosSesion(r.sesion) > 0).map(r => {
                const s = segundosSesion(r.sesion);
                return {
                    valor: s,
                    texto: String(Math.round(s)),
                    pie: r.sesion.fecha.slice(8),
                    detalle: `${fechaLegible(r.sesion.fecha)}: ${tiempoTexto(s)} · ${nombreSesion(r)}`,
                };
            }));
    }

    bloquePeriodos(raiz, registros.map(r => r.sesion));
};

const bloquePeriodos = (raiz: HTMLElement, sesiones: Sesion[]): void => {
    if (!sesiones.length) return;
    const agrupar = (clave: (fecha: string) => string) => {
        const mapa = new Map<string, { clave: string; sesiones: number; vol: number; seg: number; min: number }>();
        for (const s of sesiones) {
            const k = clave(s.fecha);
            const w = mapa.get(k) ?? { clave: k, sesiones: 0, vol: 0, seg: 0, min: 0 };
            w.sesiones++;
            w.vol += volumenSesion(s);
            w.seg += segundosSesion(s);
            w.min += Number(s.duracionMin) || 0;
            mapa.set(k, w);
        }
        return [...mapa.values()].sort((a, b) => b.clave.localeCompare(a.clave));
    };
    const semanas = agrupar(lunesDe);
    const meses = agrupar(f => f.slice(0, 7));

    const caja = tarjeta(raiz, "Por periodo", "semanas y meses");
    const lista = el("div");
    caja.appendChild(lista);
    let todo = false;
    const pintar = (): void => {
        lista.empty();
        const filas = [
            ...semanas.slice(0, todo ? 8 : 2).map(w => ({ ...w, nombre: `Semana ${diaMes(w.clave)}` })),
            ...meses.slice(0, todo ? 6 : 1).map(m => ({
                ...m, nombre: `${nombreMes(Number(m.clave.slice(5, 7)) - 1)} ${m.clave.slice(0, 4)}`,
            })),
        ];
        for (const w of filas) {
            const fila = el("div", "gym-est-periodo");
            const trabajo = w.vol > 0 ? volumenCorto(w.vol) : w.seg > 0 ? tiempoTexto(w.seg) : "–";
            const detalle = `${w.sesiones} ${w.sesiones === 1 ? "sesión" : "sesiones"}`
                + (w.vol > 0 && w.seg > 0 ? ` · ${tiempoTexto(w.seg)} de trabajo` : "");
            fila.append(
                el("b", null, w.nombre), el("b", "gym-est-azul", trabajo),
                el("span", null, detalle), el("span", null, w.min ? `${w.min} min` : "–"),
            );
            lista.appendChild(fila);
        }
    };
    pintar();
    if (semanas.length > 2 || meses.length > 1) {
        const mas = btn("Ver más", "gym-est-mas", () => {
            todo = !todo;
            mas.textContent = todo ? "Ver menos" : "Ver más";
            pintar();
        });
        caja.appendChild(mas);
    }
};

const bloqueRecords = (
    raiz: HTMLElement, registros: RegistroSesion[], origen: (r: RegistroSesion) => string,
): void => {
    const caja = tarjeta(raiz, "Récords de sesión");
    caja.classList.add("gym-est-records");
    if (!registros.length) {
        caja.appendChild(el("div", "gym-est-vacio", "Registra tu primera sesión para ver los récords."));
        return;
    }
    const fila = (nombre: string, valor: string, r: RegistroSesion): void => {
        const f = el("div", "gym-est-record");
        const derecha = el("div");
        derecha.append(el("b", null, valor), el("div", "gym-est-nota",
            `${fechaLegible(r.sesion.fecha)} · ${origen(r)}`));
        f.append(el("span", "gym-dato-k", nombre), derecha);
        caja.appendChild(f);
    };
    const masSeries = [...registros].sort((a, b) => totalSeries(b.sesion) - totalSeries(a.sesion))[0];
    fila("Más series", `${totalSeries(masSeries.sesion)} series`, masSeries);
    const larga = registros.filter(r => Number(r.sesion.duracionMin) > 0)
        .sort((a, b) => Number(b.sesion.duracionMin) - Number(a.sesion.duracionMin))[0];
    if (larga) fila("Sesión más larga", `${Number(larga.sesion.duracionMin)} min`, larga);
};

/* ---------- Ejercicios ---------- */

type Entrada = EntradaHistorial & { rutinaId?: string; rutinaNombre?: string; diaNombre?: string };

interface EjercicioEst {
    clave: string;
    ejercicioId: string;
    nombre: string;
    tipo: TipoEjercicio;
    historial: Entrada[];
}

const tipoTexto = (tipo: TipoEjercicio): string =>
    tipo === "peso" ? "Peso" : tipo === "tiempo" ? "Tiempo" : "Intervalo";

const segundosEntrada = (h: Entrada): number =>
    h.series.reduce((t, s) => t + (Number(s.duracionSeg) || 0), 0);

/** Compara lo planificado con lo hecho. `cumplido` es falso si faltaron series. */
const planContraHecho = (e: EjercicioEst, h: Entrada): { texto: string; cumplido: boolean } | null => {
    const objetivo = h.sesion.ejercicios.find(x => x.ejercicioId === e.ejercicioId)?.objetivoPlan;
    if (!objetivo) return null;
    const delta = h.series.length - objetivo.series;
    let texto = `${objetivo.series} planificadas, ${h.series.length} hechas`;
    if (delta) texto += ` (${delta > 0 ? "+" : "−"}${Math.abs(delta)} ${Math.abs(delta) === 1 ? "serie" : "series"})`;
    if (e.tipo === "peso" && objetivo.pesoObjetivo != null) {
        const pesos = h.series.map(s => s.peso).filter((p): p is number => typeof p === "number" && Number.isFinite(p));
        const min = pesos.length ? Math.min(...pesos) : null;
        const max = pesos.length ? Math.max(...pesos) : null;
        const rango = min == null || max == null ? "sin peso registrado"
            : min === max ? pesoTexto(min) : `${pesoTexto(min)}–${pesoTexto(max)}`;
        texto += ` · ${pesoTexto(objetivo.pesoObjetivo)} → ${rango}`;
    }
    return { texto, cumplido: delta >= 0 };
};

const tarjetaSesion = (
    e: EjercicioEst, h: Entrada, conNombre: boolean,
): HTMLDivElement => {
    const t = el("div", "gym-tarjeta gym-est-tarjeta gym-est-sesion");
    const ejercicioSesion = h.sesion.ejercicios.find(x => x.ejercicioId === e.ejercicioId);
    const cab = el("div", "gym-est-cab");
    const origen = [h.rutinaNombre, h.diaNombre || h.diaId].filter(Boolean).join(" · ");
    cab.append(
        el("b", null, fechaLegible(h.fecha)),
        el("div", "gym-est-nota", conNombre ? `${e.nombre} · ${origen}` : origen),
    );
    t.appendChild(cab);
    if (ejercicioSesion?.ejercicioPlanificado) {
        t.appendChild(el("div", "gym-est-nota", `Planificado: ${ejercicioSesion.ejercicioPlanificado.nombre}`));
    }

    (ejercicioSesion?.series ?? h.series).forEach((s, i) => {
        if (!s.saltada && !serieConDatos(s)) return;
        const fila = el("div", "gym-est-serie" + (s.saltada ? " saltada" : ""));
        const texto = s.saltada ? "Saltada"
            : e.tipo === "peso" ? `${s.reps ?? "–"} × ${pesoTexto(s.peso)}`
                : ejercicioSesion?.repsPesoDuranteTiempo
                    ? `${s.reps ?? "–"} × ${pesoTexto(s.peso)} · ${tiempoTexto(Number(s.duracionSeg) || 0)}`
                    : tiempoTexto(Number(s.duracionSeg) || 0);
        // textContent directo: el() cambiaría el signo «×» por un icono.
        const valor = el("b");
        valor.textContent = texto;
        fila.append(
            el("span", "gym-est-serie-n", `Serie ${i + 1}`),
            valor,
            el("span", "gym-est-check", s.saltada ? "" : "✓"),
        );
        t.appendChild(fila);
    });

    const plan = planContraHecho(e, h);
    if (plan) t.appendChild(el("div", "gym-est-plan" + (plan.cumplido ? " cumplido" : ""), plan.texto));
    const resumen = e.tipo === "peso"
        ? `Volumen ${pesoTexto(h.volumen)}` + (h.oneRM ? ` · 1RM ${pesoTexto(h.oneRM)}` : "")
        : `Trabajo ${tiempoTexto(segundosEntrada(h))}`;
    t.appendChild(el("div", "gym-est-nota", resumen));
    if (h.notas) t.appendChild(el("div", "gym-est-notas", h.notas));
    return t;
};

const cifrasEjercicio = (raiz: HTMLElement, tipo: TipoEjercicio, historial: Entrada[]): void => {
    if (tipo === "peso") {
        const peso = Math.max(0, ...historial.map(h => h.mejorPeso));
        const rm = Math.max(0, ...historial.map(h => h.oneRM));
        const reps = Math.max(0, ...historial.map(h => h.mejorReps));
        cifras(raiz, 2, [
            ["Mejor peso", pesoTexto(peso || null), "naranja"],
            ["1RM estimado", pesoTexto(rm || null), "azul"],
            ["Más repeticiones", String(reps || "–"), "verde"],
            ["Sesiones", String(historial.length), "violeta"],
        ]);
        return;
    }
    const tiempos = historial.map(h => tipo === "tiempo" ? h.mejorSeg : segundosEntrada(h));
    const datos: [string, string, Tono][] = [
        [tipo === "tiempo" ? "Mayor duración" : "Más trabajo", tiempoTexto(Math.max(0, ...tiempos)), "naranja"],
        ["Trabajo acumulado", tiempoTexto(historial.reduce((t, h) => t + segundosEntrada(h), 0)), "azul"],
        [tipo === "tiempo" ? "Series" : "Ciclos", String(historial.reduce((t, h) => t + h.series.length, 0)), "verde"],
        ["Sesiones", String(historial.length), "violeta"],
    ];
    cifras(raiz, 2, datos);
};

const graficaEjercicio = (raiz: HTMLElement, tipo: TipoEjercicio, historial: Entrada[]): void => {
    const caja = tarjeta(raiz, "Evolución", tipoTexto(tipo));
    const titulo = (h: Entrada, valor: string): string => h.rutinaNombre ? `${valor} · ${h.rutinaNombre}` : valor;
    const opciones = { alto: 200, ancho: 360 };
    if (tipo === "peso") {
        grafica(caja, [
            {
                nombre: `Mejor peso (${pesoActual()})`, color: CONFIG.NARANJA,
                puntos: historial.map(h => ({
                    ts: tsDe(h.fecha), v: pesoMostrar(h.mejorPeso) ?? 0,
                    titulo: titulo(h, pesoTexto(h.mejorPeso)),
                })),
            },
            {
                nombre: "1RM estimado", color: CONFIG.AZUL,
                puntos: historial.map(h => ({
                    ts: tsDe(h.fecha), v: pesoMostrar(h.oneRM) ?? 0, titulo: titulo(h, pesoTexto(h.oneRM)),
                })),
            },
        ], opciones);
        return;
    }
    grafica(caja, [{
        nombre: tipo === "tiempo" ? "Mejor duración (s)" : "Trabajo por sesión (s)",
        color: CONFIG.NARANJA,
        puntos: historial.map(h => {
            const s = tipo === "tiempo" ? h.mejorSeg : segundosEntrada(h);
            return { ts: tsDe(h.fecha), v: s, titulo: titulo(h, tiempoTexto(s)) };
        }),
    }], { ...opciones, fmt: v => `${Math.round(v)} s` });
};

/** Buscador, pastillas de ejercicios y detalle del elegido. */
const exploradorEjercicios = (
    raiz: HTMLElement, vista: Vista, ejercicios: EjercicioEst[],
    visible: (h: Entrada) => boolean,
): void => {
    const buscador = el("input", "gym-est-busqueda");
    buscador.type = "search";
    buscador.placeholder = "Buscar ejercicio";
    buscador.setAttribute("aria-label", "Buscar ejercicio");
    const pastillas = el("div", "gym-est-chips gym-est-lista");
    const detalle = el("div", "gym-est-panel");
    raiz.append(buscador, pastillas, detalle);

    const pintar = (): void => {
        const q = buscador.value.trim().toLocaleLowerCase("es");
        const lista = ejercicios
            .map(e => ({ ...e, historial: e.historial.filter(visible) }))
            .filter(e => e.historial.length
                && (!q || `${e.nombre} ${tipoTexto(e.tipo)}`.toLocaleLowerCase("es").includes(q)));
        pastillas.empty();
        detalle.empty();
        if (!lista.length) {
            detalle.appendChild(el("div", "gym-est-vacio",
                ejercicios.length ? "No hay registros con esos filtros." : "Todavía no hay series registradas."));
            return;
        }
        const actual = lista.find(e => e.clave === vista.ejercicio);
        const todos = vista.ejercicio === TODOS;
        const elegido = todos ? null : actual ?? lista[0];
        const repetido = (e: EjercicioEst): boolean => lista.filter(x => x.nombre === e.nombre).length > 1;
        for (const e of lista) {
            pastillas.appendChild(chip(repetido(e) ? `${e.nombre} (${tipoTexto(e.tipo)})` : e.nombre,
                e.clave === elegido?.clave, () => { vista.ejercicio = e.clave; pintar(); }));
        }
        pastillas.appendChild(chip("Todos", todos, () => { vista.ejercicio = TODOS; pintar(); }));

        if (elegido) {
            cifrasEjercicio(detalle, elegido.tipo, elegido.historial);
            graficaEjercicio(detalle, elegido.tipo, elegido.historial);
        }
        const sesiones = (elegido ? [elegido] : lista)
            .flatMap(e => e.historial.map(h => ({ e, h })))
            .sort((a, b) => b.h.fecha.localeCompare(a.h.fecha));
        const contenedor = el("div", "gym-est-panel");
        detalle.appendChild(contenedor);
        let mostradas = 0;
        const mas = btn("Ver más sesiones", "gym-est-mas", null);
        const anadir = (): void => {
            for (const { e, h } of sesiones.slice(mostradas, mostradas + 6)) {
                contenedor.appendChild(tarjetaSesion(e, h, todos));
            }
            mostradas += 6;
            if (mostradas >= sesiones.length) mas.remove();
        };
        mas.onclick = anadir;
        detalle.appendChild(mas);
        anadir();
    };
    buscador.oninput = pintar;
    pintar();
};

/* ---------- Cuerpo ---------- */

const seccionMedidas = (
    raiz: HTMLElement, medidas: LecturaNota<MedidasDatos>, alRegistrar?: () => void,
): void => {
    const registrar = (): void => {
        if (alRegistrar) raiz.appendChild(btn("⚖️ Registrar medidas", "primario gym-btn-ancho", alRegistrar));
    };
    if (medidas.error) {
        raiz.appendChild(el("div", "gym-error-vista", `⚠️ No pude cargar las medidas: ${medidas.error}`));
        return;
    }
    const regs = (medidas.datos?.registros ?? [])
        .filter(r => esFechaValida(r.fecha) && Number.isFinite(Number(r.pesoKg)));
    if (!regs.length) {
        raiz.appendChild(el("div", "gym-est-vacio", "Sin medidas todavía."));
        registrar();
        return;
    }
    const u = ultimaMedida(medidas.datos);
    const deltaKg = regs.length > 1 ? Number(regs[regs.length - 1].pesoKg) - Number(regs[0].pesoKg) : 0;
    const delta = (deltaKg < 0 ? -1 : 1) * (pesoMostrar(Math.abs(deltaKg)) ?? 0);
    cifras(raiz, 2, [
        ["Peso actual", pesoTexto(u.pesoKg), "azul", u.fecha ? `medida el ${fechaLegible(u.fecha)}` : ""],
        ["IMC", u.imc ? decimal(u.imc) : "–", u.imc && u.imc >= 25 ? "naranja" : "verde", `${regs.length} medidas`],
        ["Talla", tallaTexto(u.tallaCm), "violeta"],
        ["Desde el inicio", `${delta > 0 ? "+" : ""}${decimal(delta, 1)} ${pesoActual()}`,
            delta <= 0 ? "verde" : "naranja", `primera: ${pesoTexto(regs[0].pesoKg)}`],
    ]);
    const caja = tarjeta(raiz, "Peso");
    grafica(caja, [{
        nombre: `Peso (${pesoActual()})`, color: CONFIG.VERDE,
        puntos: regs.map(r => ({ ts: tsDe(r.fecha), v: pesoMostrar(r.pesoKg) ?? 0, titulo: pesoTexto(r.pesoKg) })),
    }], { alto: 190, ancho: 360, fmt: v => decimal(v, 1) });
    registrar();
};

/* ---------- Estadísticas de una rutina ---------- */

const constancia = (raiz: HTMLElement, rutina: Rutina): void => {
    const actual = semanaActual(rutina);
    if (actual < 1) return;
    const filas: HTMLDivElement[] = [];
    for (let semana = Math.max(1, actual - 5); semana <= actual; semana++) {
        const desde = sumarDias(rutina.inicio, (semana - 1) * 7);
        let hasta = sumarDias(desde, 6);
        if (esFechaValida(rutina.fin) && hasta > rutina.fin) hasta = rutina.fin;
        const dias = programados(rutina, desde, hasta);
        if (!dias.length) continue;
        const fila = el("div", "gym-est-semana");
        const puntos = el("div", "gym-est-puntos");
        let hechos = 0;
        for (const p of dias) {
            const hecho = sesionesEn(rutina, p.fecha).length > 0;
            if (hecho) hechos++;
            const punto = el("span", "gym-est-punto" + (hecho ? " hecho" : ""));
            punto.title = `${fechaLegible(p.fecha)}: ${hecho ? "hecho" : "sin registrar"}`;
            puntos.appendChild(punto);
        }
        puntos.setAttribute("role", "img");
        puntos.setAttribute("aria-label", `${hechos} de ${dias.length} días hechos`);
        fila.append(el("span", "gym-dato-k", `Semana ${semana}`), puntos);
        filas.push(fila);
    }
    if (!filas.length) return;
    tarjeta(raiz, "Constancia").append(...filas);
};

export function seccionEstadisticas(
    c: HTMLElement, rutina: Rutina, medidas: LecturaNota<MedidasDatos>, alRegistrarMedidas?: () => void,
    alVerCorrecciones?: () => void,
): void {
    if (vistaRutina.rutinaId !== rutina.id) {
        vistaRutina = { pestana: "resumen", filtros: filtrosVacios(), ejercicio: null, rutinaId: rutina.id };
    }
    const vista = vistaRutina;
    const registros = registrosDe([rutina]);
    const semana = semanaActual(rutina);
    const total = semanasTotales(rutina);
    const textoSemana = `${semana} de ${total || "?"}`;

    const resumen = (panel: HTMLElement): void => {
        if (esLibre(rutina)) {
            const res = resumenLibre(rutina);
            destacado(panel, anillo(total ? semana / total * 100 : 0, String(res.dias), "días", "naranja"), [
                ["Sesiones", String(registros.length), "verde"],
                ["Racha", `${res.racha} semanas`, "naranja"],
                ["Mejor racha", `${res.mejorRacha} semanas`],
                ["Semana", textoSemana, "naranja"],
            ]);
        } else {
            const a = adherencia(rutina);
            const pct = Number.isFinite(a.pct) ? a.pct : 0;
            destacado(panel, anillo(pct, Number.isFinite(a.pct) ? `${Math.round(a.pct)}%` : "–", "adherencia", "verde"), [
                ["Sesiones", String(registros.length), "verde"],
                ["Días cumplidos", `${a.hechas} de ${a.programadas}`],
                ["Racha", `${a.racha || 0} seguidas`, "naranja"],
                ["Mejor racha", String(a.mejorRacha || 0)],
                ["Semana", textoSemana, "naranja"],
            ]);
            constancia(panel, rutina);
        }
        bloquesSesiones(panel, registros, r => nombreDia(rutina, r.sesion.diaId));
        bloqueRecords(panel, registros, r => nombreDia(rutina, r.sesion.diaId));
        if (alVerCorrecciones) {
            panel.appendChild(btn("🕘 Historial de correcciones", "gym-btn-ancho", alVerCorrecciones));
        }
    };

    const ejercicios = (panel: HTMLElement): void => {
        const porClave = new Map<string, EjercicioEst>();
        for (const e of ejerciciosConDatos(rutina)) {
            for (const h of historialEjercicio(rutina, e.id)) {
                if (!esFechaValida(h.fecha)) continue;
                const clave = `${e.id}\u0000${h.tipoEjercicio}`;
                const actual = porClave.get(clave) ?? {
                    clave, ejercicioId: e.id, nombre: e.nombre || e.id, tipo: h.tipoEjercicio, historial: [],
                };
                actual.historial.push({ ...h, diaNombre: nombreDia(rutina, h.diaId) });
                porClave.set(clave, actual);
            }
        }
        const f = vista.filtros;
        const repintar = (): void => { panel.empty(); ejercicios(panel); };
        const dias = [...new Set(registros.map(r => r.sesion.diaId).filter(Boolean))];
        if (dias.length > 1) {
            const fila = el("div", "gym-est-chips");
            for (const [id, texto] of [["", "Todos los días"], ...dias.map(d => [d, nombreDia(rutina, d)])]) {
                fila.appendChild(chip(texto, f.dia === id, () => { f.dia = id; repintar(); }));
            }
            panel.appendChild(fila);
        }
        chipsPeriodo(panel, f, [["hoy", "Hoy"], ["4s", "4 semanas"], ["fechas", "Fechas"]], repintar);
        exploradorEjercicios(panel, vista, [...porClave.values()],
            h => enRango(h.fecha, f) && (!f.dia || h.diaId === f.dia));
    };

    const contenedor = el("div", "gym-est");
    c.appendChild(contenedor);
    subPestanas(contenedor, vista, {
        resumen, ejercicios, cuerpo: panel => seccionMedidas(panel, medidas, alRegistrarMedidas),
    });
}

/* ---------- Estadísticas globales (Inicio) ---------- */

export async function pintarEstadisticasGlobales(cont: HTMLElement, alRegistrarMedidas?: () => void): Promise<void> {
    let progresion: ProgresionEjercicioGlobal[];
    try {
        progresion = await progresionGlobal();
    } catch (err: unknown) {
        console.error("[Gym Stone progresión]", err);
        cont.appendChild(el("div", "gym-error-vista",
            `⚠️ No pude cargar el historial de progresión: ${msgError(err)}`));
        return;
    }
    const [{ indice, error }, medidas] = await Promise.all([leerIndice(), leerMedidas()]);
    if (error) cont.appendChild(el("div", "gym-error-vista", `⚠️ No pude leer algunos archivos de rutina: ${error}`));
    const lecturas = await Promise.all(indice.rutinas.map(r => leerRutina(r.id)));
    const rutinas: Rutina[] = [];
    for (const lectura of lecturas) {
        if (lectura.error || !lectura.datos) {
            cont.appendChild(el("div", "gym-error-vista",
                `⚠️ No pude incluir una rutina en el resumen global: ${lectura.error ?? "archivo vacío"}`));
        } else rutinas.push(lectura.datos);
    }

    const vista = vistaGlobal;
    const f = vista.filtros;
    if (f.rutina && !indice.rutinas.some(r => r.id === f.rutina)) f.rutina = "";
    const todos = registrosDe(rutinas);
    const enFiltro = (rutinaId: string | undefined, fecha: string): boolean =>
        (!f.rutina || rutinaId === f.rutina) && enRango(fecha, f);

    const filtros = (panel: HTMLElement, repintar: () => void): void => {
        const selector = el("select", "gym-est-selector" + (f.rutina ? " activo" : ""));
        selector.setAttribute("aria-label", "Rutina");
        for (const { id, nombre } of [{ id: "", nombre: "Todas las rutinas" },
            ...[...indice.rutinas].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))]) {
            const opcion = el("option");
            opcion.value = id;
            opcion.textContent = nombre;
            selector.appendChild(opcion);
        }
        selector.value = f.rutina;
        selector.onchange = () => { f.rutina = selector.value; repintar(); };
        chipsPeriodo(panel, f, [["4s", "4 semanas"], ["3m", "3 meses"], ["fechas", "Fechas"]], repintar, selector);
    };

    const resumen = (panel: HTMLElement): void => {
        const repintar = (): void => { panel.empty(); resumen(panel); };
        const lunes = lunesDe(hoy());
        const semana = todos.filter(r => r.sesion.fecha >= lunes && r.sesion.fecha <= hoy()).length;
        const previstas = rutinas.filter(r => r.estado === "activa" && !esLibre(r))
            .reduce((t, r) => t + (r.dias ?? []).reduce((n, d) => n + (d.diasSemana ?? []).length, 0), 0);
        const cuenta = (estado: string): string => String(indice.rutinas.filter(r => r.estado === estado).length);
        destacado(panel, anillo(previstas ? semana / previstas * 100 : semana ? 100 : 0,
            String(semana), "esta semana", "naranja"), [
            ["Sesiones totales", String(todos.length), "verde"],
            ["Rutinas", String(indice.rutinas.length), "naranja"],
            ["Activas", cuenta("activa"), "verde"],
            ["En pausa", cuenta("pausada")],
            ["Finalizadas", cuenta("finalizada"), "azul"],
        ]);
        filtros(panel, repintar);
        const registros = todos.filter(r => enFiltro(r.rutina.id, r.sesion.fecha));
        const origen = (r: RegistroSesion): string => r.rutina.nombre || "Rutina";
        bloquesSesiones(panel, registros, r => `${origen(r)} · ${nombreDia(r.rutina, r.sesion.diaId)}`);
        bloqueRecords(panel, registros, origen);
    };

    const ejercicios = (panel: HTMLElement): void => {
        const repintar = (): void => { panel.empty(); ejercicios(panel); };
        filtros(panel, repintar);
        exploradorEjercicios(panel, vista, progresion.map(e => ({
            clave: `${e.ejercicioId}\u0000${e.tipoEjercicio}`,
            ejercicioId: e.ejercicioId, nombre: e.nombre, tipo: e.tipoEjercicio, historial: e.historial,
        })), h => enFiltro(h.rutinaId, h.fecha));
    };

    const contenedor = el("div", "gym-est");
    cont.appendChild(contenedor);
    subPestanas(contenedor, vista, {
        resumen, ejercicios, cuerpo: panel => seccionMedidas(panel, medidas, alRegistrarMedidas),
    });
}
