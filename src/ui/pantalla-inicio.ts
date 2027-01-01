import { CONFIG } from "../config";
import { carpetaDatos, rutaMedidas } from "../ajustes";
import {
    adherencia, borrarRutina, diaProgramado, esLibre, leerIndice, leerMedidas, leerRutina,
    resumenLibre, transcurrida, ultimaMedida,
} from "../datos";
import type { IndiceRutina, Rutina } from "../tipos";
import { diffDias, fechaLegible, hoy, msgError } from "../util";
import { pesoTexto, tallaTexto } from "../unidades";
import { btn, confirmar, el, toast } from "./componentes";
import { pintarNavegacion, pintarTituloSeccion, type BotonNav } from "./cabecera";
import { pintarGestionEjercicios } from "./ejercicios-ui";
import { formularioMedidas } from "./registro";
import { pintarResumenProgresion } from "./progresion";
import {
    elegirDiaGuiada, prepararBotonSesionGuiada, retomarSesionGuiadaMinimizada,
} from "./sesion-guiada";
import { abrirTemporizador } from "./temporizador";
import { abrirFormulario, abrirRutina } from "./vistas";

type SeccionInicio = "rutinas" | "estadisticas" | "ejercicios";

export class PantallaInicio {

    seccion: SeccionInicio = "rutinas";

    constructor(private readonly alRepintar: () => void) {}

    private irA(s: SeccionInicio): void {
        this.seccion = s;
        this.alRepintar();
    }

    async pintar(cont: HTMLElement): Promise<void> {

        const franja = cont.createDiv({ cls: "gym-franja" });
        this.pintarEncabezado(franja);

        const pestana = (texto: string, s: SeccionInicio): BotonNav =>
            ({ texto, activo: this.seccion === s, alPulsar: () => this.irA(s) });
        pintarNavegacion(franja, [
            pestana("Rutinas", "rutinas"),
            pestana("Estadísticas", "estadisticas"),
            pestana("Ejercicios", "ejercicios"),
        ]).classList.add("gym-pestanas");

        if (this.seccion === "ejercicios") return this.pintarEjercicios(cont);
        if (this.seccion === "estadisticas") {
            const contenido = el("div", "gym-inicio-contenido");
            cont.appendChild(contenido);
            return pintarResumenProgresion(contenido, {
                estadisticasGlobales: true,
                alRegistrarMedidas: () => void this.abrirMedidas(),
            });
        }
        return this.pintarRutinas(cont);
    }

    private pintarEncabezado(cont: HTMLElement): void {
        const cab = cont.createDiv({ cls: "gym-encabezado" });
        const titulos = cab.createDiv({ cls: "gym-encabezado-titulos" });
        const fecha = new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
        titulos.createDiv({ cls: "gym-encabezado-sub", text: fecha.charAt(0).toUpperCase() + fecha.slice(1) });
        titulos.createDiv({ cls: "gym-encabezado-titulo", text: "Inicio" });
        const reloj = btn("⏱", "gym-btn-icono", () => void abrirTemporizador());
        reloj.title = "Temporizador";
        reloj.setAttribute("aria-label", "Temporizador");
        cab.appendChild(reloj);
    }

    private async pintarRutinas(cont: HTMLElement): Promise<void> {
        const { indice, error } = await leerIndice();
        if (error) {
            cont.createDiv({
                cls: "gym-error-vista",
                text: "⚠️ " + error + " — revisa los archivos individuales indicados; las demás rutinas siguen disponibles.",
            });
        }

        const orden = [...indice.rutinas].sort((a, b) =>
            (a.estado === "activa" ? 0 : a.estado === "pausada" ? 1 : 2) - (b.estado === "activa" ? 0 : b.estado === "pausada" ? 1 : 2)
            || (b.modificada ?? "").localeCompare(a.modificada ?? ""));

        // La destacada es la activa que tiene sesión hoy; si ninguna, la primera activa.
        const activas: { fila: IndiceRutina; rutina: Rutina }[] = [];
        for (const fila of orden.filter(f => f.estado === "activa")) {
            const r = await leerRutina(fila.id);
            if (r.datos && !r.error && !transcurrida(r.datos)) activas.push({ fila, rutina: r.datos });
        }
        const destacada = activas.find(a => diaProgramado(a.rutina, hoy())) ?? activas[0];
        if (destacada) this.pintarHoy(cont, destacada.rutina);

        await this.pintarCifras(cont, destacada?.rutina);

        if (!orden.length) {
            cont.createDiv({
                cls: "gym-vacio",
                text: "🏋️ Aún no hay rutinas: pulsa «Nueva rutina» para crear la primera.",
            });
        } else {
            cont.createDiv({ cls: "gym-apartado", text: "Tus rutinas" });
            const lista = cont.createDiv({ cls: "gym-lista-rutinas" });
            const principal = destacada?.fila.id ?? orden[0].id;
            for (const f of [...orden].sort((a, b) => Number(b.id === principal) - Number(a.id === principal)))
                lista.appendChild(this.tarjeta(f, f.id === principal));
        }

        const pie = cont.createDiv({ cls: "gym-pie-fijo" });
        pie.appendChild(btn("＋ Nueva rutina", "primario gym-btn-ancho", () => void abrirFormulario({ modo: "crear" })));
    }

    private pintarHoy(cont: HTMLElement, r: Rutina): void {
        const libre = esLibre(r);
        const dia = libre ? null : diaProgramado(r, hoy());
        const hecha = (r.sesiones ?? []).some(s => s.fecha === hoy() && !s.enCurso);
        const caja = cont.createDiv({ cls: "gym-tarjeta gym-tarjeta-hoy" });
        caja.createDiv({ cls: "gym-tarjeta-etiqueta", text: hecha ? "HECHO HOY" : "PARA HOY" });
        caja.createDiv({
            cls: "gym-tarjeta-titulo",
            text: dia?.nombre ?? (libre ? r.nombre : "Sin sesión programada"),
        });
        const n = dia?.ejercicios?.length ?? 0;
        caja.createDiv({
            cls: "gym-tarjeta-sub",
            text: dia ? `${r.nombre} · ${n} ${n === 1 ? "ejercicio" : "ejercicios"}` : libre ? "Rutina libre" : r.nombre,
        });
        const texto = libre || dia ? "🎯 Empezar sesión guiada" : "🎯 Entrenar igualmente";
        const empezar = btn(texto, "verde gym-btn-ancho", () => {
            if (!retomarSesionGuiadaMinimizada()) elegirDiaGuiada(r, () => this.alRepintar());
        });
        prepararBotonSesionGuiada(empezar, false, texto);
        caja.appendChild(empezar);
    }

    private async pintarCifras(cont: HTMLElement, r?: Rutina): Promise<void> {
        const medidas = await leerMedidas();
        if (medidas.error) toast("⚠️ " + medidas.error, false);
        const ult = ultimaMedida(medidas.datos);
        const fila = cont.createDiv({ cls: "gym-cifras" });
        const cifra = (k: string, v: string, extra = ""): void => {
            const c = fila.createDiv({ cls: "gym-tarjeta gym-cifra" });
            c.createDiv({ cls: "gym-cifra-k", text: k });
            c.createDiv({ cls: "gym-cifra-v", text: v });
            if (extra) c.createDiv({ cls: "gym-cifra-k", text: extra });
        };
        cifra("Peso", ult.pesoKg != null ? pesoTexto(ult.pesoKg) : "–");
        cifra("IMC", ult.imc != null ? ult.imc.toFixed(1) : "–", ult.tallaCm != null ? tallaTexto(ult.tallaCm) : "");
        cifra("Racha", r ? String(esLibre(r) ? resumenLibre(r).racha : adherencia(r).racha) : "–",
            r && esLibre(r) ? "semanas" : "");
    }

    private pintarEjercicios(cont: HTMLElement): void {
        pintarTituloSeccion(cont, "🗂 Ejercicios", "nombres y grupos musculares de todo el vault");
        const caja = cont.createDiv({ cls: "gym-ejercicios-inline" });
        pintarGestionEjercicios(caja);
    }

    private tarjeta(f: IndiceRutina, grande: boolean): HTMLElement {
        const t = el("div", "gym-tarjeta gym-tarjeta-rutina" + (grande ? " grande" : ""));
        const cab = t.createDiv({ cls: "gym-tarjeta-cab" });
        const punto = cab.createSpan({ cls: "gym-punto" });
        punto.style.background = this.estadoColor(f);
        const textos = cab.createDiv({ cls: "gym-flex1" });
        textos.createDiv({ cls: "gym-tarjeta-nombre", text: f.nombre });

        const sem = this.semanaDe(f);
        const estado = f.estado === "pausada" ? "Pausada" : f.estado === "finalizada" ? "Finalizada"
            : sem > f.semanas ? "Transcurrida" : "Activa";
        const semana = sem > 0 ? `Semana ${sem} de ${f.semanas || "?"}` : "";
        const fechas = f.inicio ? `${fechaLegible(f.inicio)} → ${f.fin ? fechaLegible(f.fin) : "…"}` : "";

        const abrir = btn(grande ? "Abrir rutina" : "Abrir", "", () => void abrirRutina(f.id));
        const borrar = btn("🗑", "gym-btn-icono peligro", () => void this.borrar(f));
        borrar.title = "Borrar rutina";
        borrar.setAttribute("aria-label", borrar.title);

        if (!grande) {
            textos.createDiv({ cls: "gym-tarjeta-sub", text: [estado, semana].filter(Boolean).join(" · ") });
            cab.append(abrir, borrar);
            return t;
        }
        cab.createSpan({ cls: "gym-tarjeta-estado", text: estado }).style.color = this.estadoColor(f);
        const barra = t.createDiv({ cls: "gym-barra" });
        barra.createDiv().style.width = `${Math.min(100, (sem / (f.semanas || 1)) * 100)}%`;
        t.createDiv({ cls: "gym-tarjeta-sub", text: [semana, fechas].filter(Boolean).join(" · ") });
        const acciones = t.createDiv({ cls: "gym-tarjeta-acciones" });
        const editar = btn("✏️", "gym-btn-icono", () => void abrirFormulario({ modo: "editar", rutinaId: f.id }));
        editar.title = "Editar rutina";
        editar.setAttribute("aria-label", editar.title);
        acciones.append(abrir, editar, borrar);
        return t;
    }

    private async borrar(f: IndiceRutina): Promise<void> {
        const ok = await confirmar("🗑 Borrar rutina",
            `¿Borrar «${f.nombre}»? Se eliminará su archivo de datos. Esta acción no se puede deshacer. Las plantillas y las medidas no se tocan.`,
            "Borrar", "Cancelar", true);
        if (!ok) return;
        try {
            await borrarRutina(f.id);
            toast(`🗑 Rutina «${f.nombre}» borrada`);
            this.alRepintar();
        } catch (e: unknown) {
            console.error("[Gym Stone borrar]", e);
            toast("⚠️ No pude borrar la rutina: " + msgError(e), false);
        }
    }

    private async abrirMedidas(): Promise<void> {
        const medidas = await leerMedidas();
        if (medidas.error) toast("⚠️ " + medidas.error, false);
        formularioMedidas(medidas, () => this.alRepintar());
    }

    private semanaDe(f: IndiceRutina): number {
        const d = diffDias(f.inicio, hoy()) + 1;
        if (d <= 0) return 0;
        return Math.min(Math.ceil(d / 7), f.semanas || 1);
    }

    private estadoColor = (f: IndiceRutina): string =>
        f.estado === "pausada" ? "var(--text-muted)"
            : f.estado === "finalizada" || this.semanaDe(f) > f.semanas ? CONFIG.AZUL : CONFIG.VERDE;
}

export const esRutaDeInicio = (ruta: string): boolean =>
    ruta === rutaMedidas() || ruta.startsWith(carpetaDatos() + "/");
