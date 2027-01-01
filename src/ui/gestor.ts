import { CONFIG, DIAS_LARGO } from "../config";
import { rutaMedidas } from "../ajustes";
import {
    adherencia, catalogoEjercicios, diaProgramado, etiquetasDeDia, escribirRutina, esLibre,
    leerMedidas, leerRutina, medidasVacias, resumenLibre, rutaDatosDe, semanaActual,
    semanasTotales, tipoEjercicioDe, transcurrida,
} from "../datos";
import { diaSemana, fechaLegible, hoy, msgError, sumarDias } from "../util";
import type { LecturaNota, MedidasDatos, Rutina } from "../tipos";
import { btn, el, ponerTextoConIconos, toast } from "./componentes";
import { textoObjetivoDe } from "./registro";
import { pintarNavegacion } from "./cabecera";
import { abrirFormulario, abrirLista } from "./vistas";
import { abrirTemporizador } from "./temporizador";
import { elegirDiaGuiada, prepararBotonSesionGuiada } from "./sesion-guiada";
import { fijarPintar, type Pintar } from "./pintar";
import { seccionCalendario } from "./calendario";
import { formularioAnotacion, formularioMedidas } from "./registro";
import { seccionEstadisticas } from "./estadisticas";
import { abrirHistorialPrescripcion } from "./historial-prescripcion";

export type SeccionRutina = "rutina" | "calendario" | "estadisticas";

export interface OpcionesDashboard {

    rutina?: Rutina;

    alRepintar?: Pintar;

    seccion?: SeccionRutina;

    alCambiarSeccion?: (seccion: SeccionRutina) => void;
}

export const pintarDashboard = async (
    cont: HTMLElement, rutinaId: string, ops: OpcionesDashboard = {},
): Promise<void> => {
    cont.empty();

    let rutina = ops.rutina;
    if (!rutina) {
        const r = await leerRutina(rutinaId);
        if (r.error) return pintarError(cont, r.error);
        rutina = r.datos;
    }
    if (!rutina?.id) return pintarError(cont, `El archivo ${rutaDatosDe(rutinaId)} no tiene una rutina dentro.`);

    let medidas: LecturaNota<MedidasDatos> = await leerMedidas();
    if (medidas.error) {

        toast("⚠️ " + medidas.error, false);
        medidas = { datos: medidasVacias(), ruta: rutaMedidas() };
    }

    const cont2 = el("div", "gym-g");
    cont.appendChild(cont2);

    const pintar: Pintar = () => (ops.alRepintar ? ops.alRepintar() : pintarDashboard(cont, rutinaId));
    const seccion = ops.seccion ?? "rutina";
    const cambiarSeccion = (nueva: SeccionRutina): void => {
        if (ops.alCambiarSeccion) {
            ops.alCambiarSeccion(nueva);
            return;
        }
        void pintarDashboard(cont, rutinaId, { ...ops, rutina, seccion: nueva });
    };

    pintarEncabezado(cont2, rutina);
    pintarResumenRutina(cont2, rutina);
    const pestana = (texto: string, s: SeccionRutina) =>
        ({ texto, activo: seccion === s, alPulsar: () => cambiarSeccion(s) });
    pintarNavegacion(cont2, [
        pestana("Plan", "rutina"),
        pestana("Calendario", "calendario"),
        pestana("Estadísticas", "estadisticas"),
    ]).classList.add("gym-pestanas");

    if (ops.seccion === "estadisticas") {
        const contenido = el("div", "gym-rutina-contenido");
        cont2.appendChild(contenido);
        const accionesHistorial = el("div", "gym-botones");
        accionesHistorial.appendChild(btn("🕘 Historial de correcciones", "", () => abrirHistorialPrescripcion(rutina)));
        contenido.appendChild(accionesHistorial);
        seccionEstadisticas(contenido, rutina, medidas, () => formularioMedidas(medidas, pintar));
    } else if (seccion === "calendario") {
        seccionCalendario(cont2, rutina, pintar);
    } else {
        seccionDetalles(cont2, rutina, pintar);
    }
    pintarPie(cont2, rutina, pintar);

    fijarPintar(pintar);
};

const pintarError = (cont: HTMLElement, msg: string): void => {
    const c = el("div", "gym-aviso");
    c.append(el("span", null, `⚠️ ${msg}`), el("br"));
    c.append(el("span", "gym-tenue", "No toco nada hasta que el archivo de datos vuelva a estar legible."));
    cont.appendChild(c);
};

const botonIcono = (texto: string, titulo: string, alPulsar: () => void): HTMLButtonElement => {
    const b = btn(texto, "gym-btn-icono", alPulsar);
    b.title = titulo;
    b.setAttribute("aria-label", titulo);
    return b;
};

const pintarEncabezado = (c: HTMLElement, rutina: Rutina): void => {
    const cab = c.createDiv({ cls: "gym-franja" }).createDiv({ cls: "gym-encabezado" });
    cab.appendChild(botonIcono("◀", "Volver a inicio", () => void abrirLista()));
    const titulos = cab.createDiv({ cls: "gym-encabezado-titulos" });
    titulos.createDiv({ cls: "gym-encabezado-titulo", text: rutina.nombre || "Sin nombre" });
    titulos.createDiv({
        cls: "gym-encabezado-sub",
        text: (rutina.objetivo ? rutina.objetivo + " · " : "")
            + `${fechaLegible(rutina.inicio)} → ${fechaLegible(rutina.fin)}`,
    });
    cab.appendChild(botonIcono("✏️", "Editar rutina",
        () => void abrirFormulario({ modo: "editar", rutinaId: rutina.id })));
};

const anillo = (avance: number, texto: string, titulo: string): SVGSVGElement => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = activeDocument.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 80 80");
    svg.setAttribute("class", "gym-anillo-rutina");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", titulo);
    for (const clase of ["fondo", "avance"]) {
        const circulo = activeDocument.createElementNS(ns, "circle");
        for (const [k, v] of Object.entries({ cx: "40", cy: "40", r: "34", pathLength: "100", class: clase }))
            circulo.setAttribute(k, v);
        if (clase === "avance") circulo.setAttribute("stroke-dasharray", `${(avance * 100).toFixed(1)} 100`);
        svg.appendChild(circulo);
    }
    const t = activeDocument.createElementNS(ns, "text");
    t.setAttribute("x", "40");
    t.setAttribute("y", "46");
    t.textContent = texto;
    svg.appendChild(t);
    return svg;
};

const pintarResumenRutina = (c: HTMLElement, rutina: Rutina): void => {
    const semTotal = semanasTotales(rutina) || 1;
    const semActual = semanaActual(rutina);
    const caja = c.createDiv({ cls: "gym-tarjeta gym-resumen-rutina" });
    caja.appendChild(anillo(Math.max(0, Math.min(1, semActual / semTotal)),
        `${semActual || "–"} / ${semTotal}`, `Semana ${semActual} de ${semTotal}`));
    const datos = caja.createDiv({ cls: "gym-flex1" });
    const dato = (k: string, v: string, color = ""): void => {
        const f = datos.createDiv({ cls: "gym-dato" });
        f.createSpan({ cls: "gym-dato-k", text: k });
        const valor = f.createSpan({ cls: "gym-dato-v" });
        ponerTextoConIconos(valor, v);
        if (color) valor.style.color = color;
    };
    dato("Estado", estadoTxt(rutina), colorEstado(rutina));
    if (esLibre(rutina)) {
        const res = resumenLibre(rutina);
        dato("Días entrenados", String(res.dias));
        dato("Racha", `${res.racha} ${res.racha === 1 ? "semana" : "semanas"}`);
        dato("Ejercicios", String(catalogoEjercicios(rutina).length));
    } else {
        const adher = adherencia(rutina);
        dato("Días por semana", String(new Set((rutina.diasSemana ?? []).map(Number)).size || "–"));
        dato("Adherencia", Number.isFinite(adher.pct) ? `${Math.round(adher.pct)} %` : "–");
        dato("Ejercicios", String((rutina.dias ?? []).reduce((t, d) => t + (d.ejercicios?.length ?? 0), 0)));
    }
};

const pintarSemana = (c: HTMLElement, rutina: Rutina): void => {
    const lunes = sumarDias(hoy(), 1 - diaSemana(hoy()));
    const tira = c.createDiv({ cls: "gym-semana" });
    ["L", "M", "X", "J", "V", "S", "D"].forEach((letra, i) => {
        const fecha = sumarDias(lunes, i);
        const hecho = (rutina.sesiones ?? []).some(s => s.fecha === fecha && !s.enCurso);
        const plan = Boolean(diaProgramado(rutina, fecha));
        const d = tira.createDiv({
            cls: "gym-semana-dia" + (hecho ? " hecho" : fecha === hoy() ? " hoy" : plan ? " plan" : ""),
        });
        d.createDiv({ text: letra });
        d.createEl("b", { text: String(Number(fecha.slice(8))) });
        d.title = hecho ? "Entrenado" : plan ? "Programado" : "Sin sesión";
    });
};

const pintarPie = (c: HTMLElement, rutina: Rutina, pintar: Pintar): void => {
    const pie = c.createDiv({ cls: "gym-pie-fijo gym-pie-rutina" });
    pie.appendChild(botonIcono("📝", "Anotación", () => formularioAnotacion(rutina, hoy(), pintar)));
    pie.appendChild(botonIcono("⏱", "Temporizador", () => void abrirTemporizador()));
    const dia = esLibre(rutina) ? null : diaProgramado(rutina, hoy());
    const texto = dia ? `🎯 Empezar ${dia.nombre}` : "🎯 Empezar sesión guiada";
    const empezar = btn(texto, "verde", () => elegirDiaGuiada(rutina, pintar));
    prepararBotonSesionGuiada(empezar, false, texto);
    pie.appendChild(empezar);
};

const seccionDetalles = (c: HTMLElement, rutina: Rutina, pintar: Pintar): void => {
    pintarSemana(c, rutina);

    if (esLibre(rutina)) {
        const cat = catalogoEjercicios(rutina);
        const box = el("div", "gym-caja gym-margen");
        box.append(el("div", "gym-tit-naranja", "🗒 Rutina libre"));
        box.append(el("div", "gym-caja-sub",
            "Sin días de la semana ni ejercicios fijos: cada día anotas lo que haces de verdad. " +
            "Las variantes cuentan aparte («Press banca» y «Press banca con mancuernas» tienen su propia progresión)."));
        if (cat.length) {
            const chips = el("div", "gym-caja-chips");
            for (const x of cat.slice(0, 40)) chips.append(el("span", "gym-chip", x.nombre));
            box.append(chips);
            if (cat.length > 40) box.append(el("div", "gym-caja-mas", `…y ${cat.length - 40} más`));
        } else {
            box.append(el("div", "gym-caja-vacio", "Todavía no has registrado ningún ejercicio."));
        }
        c.appendChild(box);
    } else {
        // Abierto el día de hoy o, si hoy no toca, el próximo programado.
        let destacado = rutina.dias?.[0]?.id;
        for (let n = 0; n < 7; n++) {
            const d = diaProgramado(rutina, sumarDias(hoy(), n));
            if (d) { destacado = d.id; break; }
        }
        const deHoy = diaProgramado(rutina, hoy())?.id;
        const dias = [...(rutina.dias ?? [])].sort((a, b) => Number(b.id === destacado) - Number(a.id === destacado));
        for (const d of dias) {
            const box = c.createEl("details", { cls: "gym-tarjeta gym-dia" + (d.id === destacado ? " destacado" : "") });
            box.open = d.id === destacado;
            const cab = box.createEl("summary");
            const titulos = cab.createDiv({ cls: "gym-flex1" });
            titulos.createDiv({ cls: "gym-dia-nombre", text: d.nombre });
            const diasTxt = (d.diasSemana ?? []).map(n => DIAS_LARGO[(Number(n) || 1) - 1]).filter(Boolean).join(", ");
            const total = d.ejercicios?.length ?? 0;
            titulos.createDiv({
                cls: "gym-tarjeta-sub",
                text: `${diasTxt || "sin días asignados"} · ${total} ${total === 1 ? "ejercicio" : "ejercicios"}`,
            });
            if (d.id === deHoy) cab.createSpan({ cls: "gym-dia-hoy", text: "Hoy" });

            const etiquetas = etiquetasDeDia(d);
            if (etiquetas.todas.length) {
                const filaTipo = box.createDiv({ cls: "gym-cal-tipo-dia" });
                for (const etiqueta of etiquetas.todas) {
                    const clave = etiqueta.toLocaleLowerCase("es");
                    const esGrupo = etiquetas.gruposDerivados.some(g => g.toLocaleLowerCase("es") === clave);
                    filaTipo.createSpan({
                        cls: "gym-chip gym-chip-mini" + (esGrupo ? " gym-grupo" : ""), text: etiqueta,
                    });
                }
            }

            for (const e of d.ejercicios ?? []) {
                const descSeg = Number(e.descansoSeg);
                const desc = tipoEjercicioDe(e) === "intervalo"
                    ? (descSeg > 0 ? ` · desc. ${Math.round(descSeg)}s` : " · sin descanso")
                    : (e.descansoSeg ? ` · desc. ${e.descansoSeg}s` : "");
                const fila = box.createDiv({ cls: "gym-dia-ej" });
                fila.createSpan({ cls: "gym-caja-ej-nombre", text: e.nombre });
                fila.createSpan({ cls: "gym-tenue", text: `${textoObjetivoDe(e)}${desc}` });
            }
        }
    }

    if (transcurrida(rutina)) {
        const acciones = el("div", "gym-botones");
        acciones.appendChild(btn("➕ Extender 4 semanas", "", () => void extender(rutina, pintar)));
        c.appendChild(acciones);
    }
};

const estadoTxt = (r: Rutina): string =>
    r.estado === "pausada" ? "⏸ Pausada" : r.estado === "finalizada" ? "🏁 Finalizada"
        : transcurrida(r) ? "✔ Transcurrida" : "🟢 Activa";
const colorEstado = (r: Rutina): string =>
    r.estado === "pausada" ? "var(--text-muted)" : r.estado === "finalizada" || transcurrida(r)
        ? CONFIG.AZUL : CONFIG.VERDE;

const extender = async (rutina: Rutina, pintar: Pintar): Promise<void> => {
    try {
        rutina.fin = sumarDias(rutina.fin, 28);
        rutina.semanas = (semanasTotales(rutina) || 0) + 4;
        if (rutina.estado === "finalizada") rutina.estado = "activa";
        await escribirRutina(rutina);
        toast(`✅ Rutina extendida hasta el ${rutina.fin}`);
        await pintar();
    } catch (e: unknown) {
        console.error("[Gym Stone extender]", e);
        toast("⚠️ No pude extender la rutina: " + msgError(e), false);
    }
};
