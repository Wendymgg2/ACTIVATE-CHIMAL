const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const screens = [
    "login", "register", "avatarSetup",
    "dashboard", "workouts", "places",
    "challenges", "stats", "profile"
];

let sportsMap = null;
let userMarker = null;
let placeMarkers = [];
let ubicacionUsuario = null;
let rutaSeleccionada = null;

let currentUser = null;
let chosenAvatar = "🏃";
let chosenColor = "#63e64d";
let chosenImage = "";
let toastTimer;

// ==========================================
// FECHA LOCAL
// ==========================================

function obtenerFecha() {
    const hoy = new Date();

    return [
        hoy.getFullYear(),
        String(hoy.getMonth() + 1).padStart(2, "0"),
        String(hoy.getDate()).padStart(2, "0")
    ].join("-");
}

// ==========================================
// DATOS INICIALES
// ==========================================

function datosIniciales() {
    return {
        workouts: 0,
        calories: 0,
        challenges: 0,
        minutes: 0
    };
}

// ==========================================
// PREPARAR USUARIO
// ==========================================

function prepararUsuario(user) {
    user.avatarImage ??= "";

    if (!user.stats) user.stats = datosIniciales();

    user.stats.workouts ??= 0;
    user.stats.calories ??= 0;
    user.stats.challenges ??= 0;
    user.stats.minutes ??= 0;

    if (!Array.isArray(user.workoutHistory)) {
        user.workoutHistory = [];
    }

    if (!Array.isArray(user.customWorkouts)) {
        user.customWorkouts = [];
    }

    if (!Array.isArray(user.semanasConReto)) {
        user.semanasConReto = [];
    }

    if (!user.streak) {
        user.streak = {
            actual: 0,
            record: 0,
            ultimoDia: "",
            diasCompletados: []
        };
    }

    user.streak.actual ??= 0;
    user.streak.record ??= 0;
    user.streak.ultimoDia ??= "";

    if (!Array.isArray(user.streak.diasCompletados)) {
        user.streak.diasCompletados = [];
    }

    return user;
}

// ==========================================
// AVATAR
// ==========================================

function colocarAvatar(elemento, emoji, imagen) {
    if (!elemento) return;

    elemento.replaceChildren();

    if (imagen) {
        const foto = document.createElement("img");
        foto.src = imagen;
        foto.alt = "Fotografía de perfil";
        foto.className = "avatar-image";
        elemento.appendChild(foto);
    } else {
        elemento.textContent = emoji || "🏃";
    }
}

// ==========================================
// MENSAJES
// ==========================================

function toast(message) {
    const el = $("#toast");
    if (!el) return;

    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        el.classList.remove("show");
    }, 2600);
}

// ==========================================
// PANTALLAS
// ==========================================

function showScreen(id) {
    if (!screens.includes(id)) return;

    $$(".screen").forEach(screen => {
        screen.classList.toggle("active", screen.id === id);
    });

    const labels = {
        login: "Iniciar sesión",
        register: "Crear cuenta",
        avatarSetup: "Crear avatar",
        dashboard: "Panel principal",
        workouts: "Entrenamientos",
        places: "Lugares cercanos",
        challenges: "Retos y logros",
        stats: "Estadísticas",
        profile: "Mi perfil"
    };

    if ($("#pageLabel")) {
        $("#pageLabel").textContent = labels[id] || "";
    }

    $$(".nav-link[data-screen]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.screen === id);
    });

    $("#sidebar")?.classList.remove("open");

    window.scrollTo({ top: 0, behavior: "smooth" });

    if ((id === "stats" || id === "challenges") && currentUser) {
        actualizarEstadisticas();
    }

    if (id === "workouts" && currentUser) {
        mostrarEntrenamientosPersonalizados();
        bloquearEntrenamientos();
    }

    if (id === "places" && sportsMap) {
        setTimeout(() => sportsMap.invalidateSize(), 150);
    }
}

function mostrarPlataforma() {
    document.body.classList.remove("logged-out");
}

function ocultarPlataforma() {
    document.body.classList.add("logged-out");
}

// ==========================================
// SEMANA
// ==========================================

function obtenerLunes(fecha = new Date()) {
    const lunes = new Date(
        fecha.getFullYear(),
        fecha.getMonth(),
        fecha.getDate()
    );

    const dia = lunes.getDay();
    lunes.setDate(lunes.getDate() - (dia === 0 ? 6 : dia - 1));

    return lunes;
}

function formatoFecha(fecha) {
    const año = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");

    return `${año}-${mes}-${dia}`;
}

function entrenamientosDeLaSemana() {
    if (!currentUser) return [];

    const lunes = obtenerLunes();
    const lunesTexto = formatoFecha(lunes);

    const domingo = new Date(lunes);
    domingo.setDate(domingo.getDate() + 6);

    const domingoTexto = formatoFecha(domingo);

    return currentUser.workoutHistory.filter(registro =>
        registro.fecha >= lunesTexto &&
        registro.fecha <= domingoTexto
    );
}

// ==========================================
// CONTAR SESIONES DE HOY
// ==========================================

function contarSesionesHoy() {
    if (!currentUser) return 0;

    const hoy = obtenerFecha();

    return currentUser.workoutHistory.filter(
        registro => registro.fecha === hoy
    ).length;
}

// ==========================================
// BLOQUEAR AL COMPLETAR CINCO SESIONES
// ==========================================

function bloquearEntrenamientos() {
    if (!currentUser) return;

    const sesionesHoy = contarSesionesHoy();

    const botones = $$("#workoutGrid .start-workout");

    if (sesionesHoy >= 5) {
        botones.forEach(btn => {
            if (btn.dataset.completed !== "yes") {
                btn.disabled = true;
                btn.textContent = "Disponible mañana";
            }
        });

        const mensaje = $("#locationMessage");

        console.log("Límite diario alcanzado: 5 de 5 sesiones.");

    } else {
        botones.forEach(btn => {
            if (btn.dataset.completed !== "yes") {
                btn.disabled = false;
                btn.textContent = "Comenzar entrenamiento";
            }
        });
    }
}

// ==========================================
// RETO SEMANAL DE CINCO EJERCICIOS
// ==========================================

function comprobarRetoSemanal() {
    if (!currentUser) return false;

    const semanaActual = formatoFecha(obtenerLunes());
    const sesiones = entrenamientosDeLaSemana().length;

    if (
        sesiones >= 5 &&
        !currentUser.semanasConReto.includes(semanaActual)
    ) {
        currentUser.semanasConReto.push(semanaActual);
        currentUser.stats.challenges++;

        return true;
    }

    return false;
}

// ==========================================
// RACHA DIARIA
// ==========================================

function actualizarRacha() {
    if (!currentUser) return;

    const racha = currentUser.streak;
    const hoy = obtenerFecha();

    let dias = racha.actual;

    if (racha.ultimoDia) {
        const ultimaFecha = new Date(racha.ultimoDia + "T12:00:00");
        const fechaActual = new Date(hoy + "T12:00:00");

        const diferencia = Math.round(
            (fechaActual - ultimaFecha) / 86400000
        );

        if (diferencia > 1) dias = 0;
    }

    if ($("#streakCount")) {
        $("#streakCount").textContent = `🔥 ${dias} días`;
    }

    if ($("#bestStreak")) {
        $("#bestStreak").textContent = racha.record;
    }
}

// ==========================================
// GRÁFICA SEMANAL
// ==========================================

function actualizarGraficaSemanal() {
    if (!currentUser) return;

    const grafica = $("#weeklyStatsChart");
    if (!grafica) return;

    const lunes = obtenerLunes();
    const nombres = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

    const registros = entrenamientosDeLaSemana();

    const cantidades = nombres.map((nombre, indice) => {
        const fecha = new Date(lunes);
        fecha.setDate(lunes.getDate() + indice);

        const fechaTexto = formatoFecha(fecha);

        return registros.filter(
            registro => registro.fecha === fechaTexto
        ).length;
    });

    const maximo = Math.max(...cantidades, 1);

    grafica.innerHTML = cantidades.map((cantidad, indice) => {
        const altura = cantidad === 0
            ? 0
            : Math.max((cantidad / maximo) * 100, 8);

        return `
            <div style="--bar:${altura}%">
                <i></i>
                <small>${nombres[indice]} (${cantidad})</small>
            </div>
        `;
    }).join("");
}

// ==========================================
// ESTADÍSTICAS
// ==========================================

function actualizarEstadisticas() {
    if (!currentUser) return;

    prepararUsuario(currentUser);

    const d = currentUser.stats;
    const sesionesSemana = entrenamientosDeLaSemana().length;
    const progresoReto = Math.min(sesionesSemana, 5);

    const horas = Math.floor(d.minutes / 60);
    const minutos = d.minutes % 60;

    if ($("#caloriesCount")) {
        $("#caloriesCount").textContent = d.calories + " kcal";
    }

    if ($("#workoutCount")) {
        $("#workoutCount").textContent = d.workouts;
    }

    if ($("#challengeCount")) {
        $("#challengeCount").textContent = d.challenges;
    }

    if ($("#activeTime")) {
        $("#activeTime").textContent = `${horas}h ${minutos}m`;
    }

    if ($("#weeklyCount")) {
        $("#weeklyCount").textContent = sesionesSemana;
    }

    if ($("#weeklyProgress")) {
        $("#weeklyProgress").style.width =
            Math.min((sesionesSemana / 5) * 100, 100) + "%";
    }

    if ($("#statsWorkoutCount")) {
        $("#statsWorkoutCount").textContent = d.workouts;
    }

    if ($("#statsActiveTime")) {
        $("#statsActiveTime").textContent = `${horas}h ${minutos}m`;
    }

    if ($("#statsChallengeCount")) {
        $("#statsChallengeCount").textContent = d.challenges;
    }

    const challengeText = $("#challenges .challenge-card small");

    if (challengeText) {
        challengeText.textContent =
            `${progresoReto} de 5 sesiones · ${progresoReto * 20}%`;
    }

    const challengeBar = $("#challenges .challenge-card .progress-fill");

    if (challengeBar) {
        challengeBar.style.width = (progresoReto * 20) + "%";
    }

    const challengeCard = $("#challenges .challenge-card");

    if (challengeCard) {
        challengeCard.classList.toggle("completed", progresoReto >= 5);
    }

    actualizarGraficaSemanal();
    actualizarRacha();
}

// ==========================================
// PERFIL
// ==========================================

function updateProfile() {
    if (!currentUser) return;

    if ($("#welcomeName")) {
        $("#welcomeName").textContent = currentUser.name.split(" ")[0];
    }

    if ($("#sideName")) {
        $("#sideName").textContent = currentUser.name;
    }

    if ($("#profileName")) {
        $("#profileName").textContent = currentUser.name;
    }

    if ($("#profileEmail")) {
        $("#profileEmail").textContent = currentUser.email;
    }

    if ($("#detailName")) {
        $("#detailName").textContent = currentUser.name;
    }

    if ($("#detailEmail")) {
        $("#detailEmail").textContent = currentUser.email;
    }

    if ($("#detailUsername")) {
        $("#detailUsername").textContent = currentUser.username;
    }

    if ($("#avatarPreviewName")) {
        $("#avatarPreviewName").textContent = currentUser.name;
    }

    [
        "#sideAvatar",
        "#topAvatar",
        "#profileAvatar",
        "#bannerAvatar",
        "#avatarPreview"
    ].forEach(selector => {
        const el = $(selector);

        if (el) {
            colocarAvatar(
                el,
                currentUser.avatar || "🏃",
                currentUser.avatarImage || ""
            );

            el.style.setProperty(
                "--accent",
                currentUser.color || "#63e64d"
            );
        }
    });

    actualizarEstadisticas();
    bloquearEntrenamientos();
}

// ==========================================
// GUARDAR Y CARGAR USUARIO
// ==========================================

function guardarUsuario() {
    if (!currentUser) return false;

    try {
        localStorage.setItem(
            "activateChimal_" + currentUser.email,
            JSON.stringify(currentUser)
        );

        return true;
    } catch (error) {
        console.error("No se pudo guardar la cuenta:", error);
        toast("No se pudo guardar la información.");
        return false;
    }
}

function cargarUsuario(email) {
    const saved = localStorage.getItem("activateChimal_" + email);

    if (!saved) return null;

    try {
        return prepararUsuario(JSON.parse(saved));
    } catch (error) {
        console.error("No se pudo cargar la cuenta:", error);
        return null;
    }
}

// ==========================================
// ENTRAR A LA PLATAFORMA
// ==========================================

function goToApp() {
    if (!currentUser) return;

    mostrarPlataforma();
    updateProfile();
    mostrarEntrenamientosPersonalizados();
    bloquearEntrenamientos();
    showScreen("dashboard");
}

// ==========================================
// CERRAR SESIÓN
// ==========================================

function logout() {
    const confirmar = confirm(
        "¿Estás seguro de que deseas cerrar sesión en ACTIVATE + CHIMAL?"
    );

    if (!confirmar) {
        toast("Cierre de sesión cancelado.");
        return;
    }

    currentUser = null;

    sessionStorage.removeItem("activateLoggedIn");
    sessionStorage.removeItem("activateEmail");

    ocultarPlataforma();
    showScreen("login");

    toast("Has cerrado sesión correctamente.");
}

// ==========================================
// REGISTRAR RACHA
// ==========================================

function registrarEntrenamientoCompletado() {
    if (!currentUser) return;

    const hoy = obtenerFecha();
    const racha = currentUser.streak;

    if (racha.ultimoDia === hoy) return;

    if (racha.ultimoDia) {
        const anterior = new Date(racha.ultimoDia + "T12:00:00");
        const actual = new Date(hoy + "T12:00:00");

        const diferencia = Math.round(
            (actual - anterior) / 86400000
        );

        racha.actual = diferencia === 1 ? racha.actual + 1 : 1;
    } else {
        racha.actual = 1;
    }

    racha.ultimoDia = hoy;

    if (!racha.diasCompletados.includes(hoy)) {
        racha.diasCompletados.push(hoy);
    }

    racha.record = Math.max(racha.record, racha.actual);
}

// ==========================================
// REGISTRO DE CUENTA
// ==========================================

$("#registerForm")?.addEventListener("submit", e => {
    e.preventDefault();

    const name = $("#fullName")?.value.trim();
    const email = $("#regEmail")?.value.trim().toLowerCase();
    const username = $("#username")?.value.trim();
    const password = $("#regPassword")?.value;

    if (!name || !email || !username || !password) {
        toast("Completa todos los campos.");
        return;
    }

    if (name.length < 2 || username.length < 3 || password.length < 6) {
        toast("Revisa tus datos e inténtalo de nuevo.");
        return;
    }

    if (localStorage.getItem("activateChimal_" + email)) {
        toast("Ya existe una cuenta con ese correo.");
        return;
    }

    currentUser = prepararUsuario({
        name,
        email,
        username,
        avatar: "🏃",
        avatarImage: "",
        color: "#63e64d",
        password,
        stats: datosIniciales(),
        workoutHistory: [],
        customWorkouts: [],
        semanasConReto: [],
        streak: {
            actual: 0,
            record: 0,
            ultimoDia: "",
            diasCompletados: []
        }
    });

    guardarUsuario();

    sessionStorage.setItem("activateLoggedIn", "yes");
    sessionStorage.setItem("activateEmail", email);

    chosenAvatar = "🏃";
    chosenColor = "#63e64d";
    chosenImage = "";

    mostrarPlataforma();
    updateProfile();
    showScreen("avatarSetup");

    toast("¡Cuenta creada! Personaliza tu avatar.");
});

// ==========================================
// INICIAR SESIÓN
// ==========================================

$("#loginForm")?.addEventListener("submit", e => {
    e.preventDefault();

    const email = $("#loginEmail")?.value.trim().toLowerCase();
    const password = $("#loginPassword")?.value;

    if (!email || !password) {
        toast("Completa tu correo y contraseña.");
        return;
    }

    const saved = cargarUsuario(email);

    if (!saved) {
        toast("No encontramos esa cuenta. Regístrate primero.");
        return;
    }

    if (saved.password !== password) {
        toast("La contraseña es incorrecta.");
        return;
    }

    currentUser = saved;

    sessionStorage.setItem("activateLoggedIn", "yes");
    sessionStorage.setItem("activateEmail", email);

    guardarUsuario();
    goToApp();

    toast("¡Bienvenido a ACTIVATE + CHIMAL!");
});

// ==========================================
// CAMBIAR ENTRE LOGIN Y REGISTRO
// ==========================================

$$("[data-auth]").forEach(btn => {
    btn.addEventListener("click", () => {
        showScreen(btn.dataset.auth);
    });
});

// ==========================================
// NAVEGACIÓN
// ==========================================

$$("[data-screen]").forEach(btn => {
    btn.addEventListener("click", () => {
        if (!currentUser) return;
        showScreen(btn.dataset.screen);
    });
});

// ==========================================
// MENÚ MÓVIL
// ==========================================

$("#menuBtn")?.addEventListener("click", () => {
    $("#sidebar")?.classList.toggle("open");
});

// ==========================================
// BOTONES DE CERRAR SESIÓN
// ==========================================

$("#logoutBtn")?.addEventListener("click", logout);
$("#profileLogout")?.addEventListener("click", logout);

// ==========================================
// SELECCIONAR AVATAR
// ==========================================

$("#avatarChoices")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-avatar]");
    if (!btn) return;

    chosenAvatar = btn.dataset.avatar;
    chosenImage = "";

    if ($("#avatarImageInput")) {
        $("#avatarImageInput").value = "";
    }

    $$(".avatar-choice").forEach(b => {
        b.classList.toggle("selected", b === btn);
    });

    colocarAvatar($("#avatarPreview"), chosenAvatar, "");
});

// ==========================================
// SELECCIONAR COLOR
// ==========================================

$$(".color-dot").forEach(btn => {
    btn.addEventListener("click", () => {
        chosenColor = btn.dataset.color;

        $$(".color-dot").forEach(b => {
            b.classList.toggle("selected", b === btn);
        });

        if ($("#avatarPreview")) {
            $("#avatarPreview").style.setProperty("--accent", chosenColor);
            $("#avatarPreview").style.borderColor = chosenColor;
        }
    });
});

// ==========================================
// SUBIR FOTOGRAFÍA
// ==========================================

$("#avatarImageInput")?.addEventListener("change", e => {
    const archivo = e.target.files[0];
    if (!archivo) return;

    if (!archivo.type.startsWith("image/")) {
        toast("Selecciona un archivo de imagen.");
        e.target.value = "";
        return;
    }

    if (archivo.size > 1024 * 1024) {
        toast("La fotografía debe pesar máximo 1 MB.");
        e.target.value = "";
        return;
    }

    const lector = new FileReader();

    lector.onload = function () {
        chosenImage = lector.result;
        colocarAvatar($("#avatarPreview"), chosenAvatar, chosenImage);
        toast("¡Fotografía seleccionada!");
    };

    lector.onerror = function () {
        toast("No se pudo cargar la fotografía.");
        e.target.value = "";
    };

    lector.readAsDataURL(archivo);
});

// ==========================================
// GUARDAR AVATAR
// ==========================================

$("#saveAvatar")?.addEventListener("click", () => {
    if (!currentUser) return;

    currentUser.avatar = chosenAvatar;
    currentUser.color = chosenColor;
    currentUser.avatarImage = chosenImage;

    if (!guardarUsuario()) return;

    updateProfile();
    goToApp();

    toast("¡Avatar guardado correctamente!");
});

// ==========================================
// EDITAR AVATAR
// ==========================================

$("#editAvatar")?.addEventListener("click", () => {
    if (!currentUser) return;

    chosenAvatar = currentUser.avatar || "🏃";
    chosenColor = currentUser.color || "#63e64d";
    chosenImage = currentUser.avatarImage || "";

    $$(".avatar-choice").forEach(btn => {
        btn.classList.toggle(
            "selected",
            btn.dataset.avatar === chosenAvatar
        );
    });

    $$(".color-dot").forEach(btn => {
        btn.classList.toggle(
            "selected",
            btn.dataset.color === chosenColor
        );
    });

    if ($("#avatarImageInput")) {
        $("#avatarImageInput").value = "";
    }

    colocarAvatar($("#avatarPreview"), chosenAvatar, chosenImage);

    if ($("#avatarPreview")) {
        $("#avatarPreview").style.borderColor = chosenColor;
    }

    showScreen("avatarSetup");
});

// ==========================================
// AGREGAR OTRO DEPORTE
// ==========================================

async function agregarOtroEntrenamiento() {
    if (!currentUser) return;

    const titulo = prompt(
        "¿Qué deporte o entrenamiento deseas agregar?"
    );

    if (!titulo || !titulo.trim()) return;

    const duracion = prompt("¿Cuántos minutos durará?");
    const minutos = Number(duracion);

    if (
        !duracion ||
        !Number.isInteger(minutos) ||
        minutos <= 0
    ) {
        toast("Escribe una duración válida.");
        return;
    }

    try {
        const respuesta = await fetch("/guardar_deporte", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: currentUser.email,
                titulo: titulo.trim(),
                duracion: minutos
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || "No se pudo guardar.");
        }

        await mostrarEntrenamientosPersonalizados();

        toast("¡Deporte guardado correctamente!");

    } catch (error) {
        console.error(error);
        toast(error.message || "Error al guardar el deporte.");
    }
}

// ==========================================
// MOSTRAR DEPORTES GUARDADOS EN FLASK
// ==========================================

async function mostrarEntrenamientosPersonalizados() {
    if (!currentUser) return;

    const grid = $("#workoutGrid");
    if (!grid) return;

    try {
        const respuesta = await fetch(
            `/obtener_deportes?email=${encodeURIComponent(currentUser.email)}`
        );

        const deportes = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(
                deportes.error || "No se pudieron cargar los deportes."
            );
        }

        $$(".custom-workout-card", grid).forEach(card => card.remove());

        deportes.forEach(deporte => {
            const tarjeta = document.createElement("article");
            tarjeta.className = "workout-card custom-workout-card";
            tarjeta.dataset.category = "Personalizado";

            const portada = document.createElement("div");
            portada.className = "workout-cover cover-green";
            portada.textContent = "🏅";

            const contenido = document.createElement("div");
            contenido.className = "workout-info";

            const categoria = document.createElement("p");
            categoria.className = "eyebrow";
            categoria.textContent = "PERSONALIZADO";

            const titulo = document.createElement("h3");
            titulo.textContent = deporte.titulo;

            const descripcion = document.createElement("p");
            descripcion.className = "muted";
            descripcion.textContent = "Tu entrenamiento personalizado.";

            const duracion = document.createElement("div");
            duracion.className = "workout-meta";
            duracion.textContent = `◷ ${deporte.duracion} min`;

            const botonCompletar = document.createElement("button");
            botonCompletar.className = "btn secondary full start-workout";
            botonCompletar.textContent = "Comenzar entrenamiento";

            const botonEliminar = document.createElement("button");
            botonEliminar.className = "btn danger-outline full";
            botonEliminar.textContent = "Eliminar deporte";

            botonEliminar.addEventListener("click", () => {
                eliminarEntrenamiento(deporte.id);
            });

            contenido.append(
                categoria,
                titulo,
                descripcion,
                duracion,
                botonCompletar,
                botonEliminar
            );

            tarjeta.append(portada, contenido);
            grid.appendChild(tarjeta);
        });

        const filtroActivo =
            $("#workoutFilters .filter.active")?.dataset.filter || "Todos";

        $$(".workout-card", grid).forEach(card => {
            card.hidden =
                filtroActivo !== "Todos" &&
                card.dataset.category !== filtroActivo;
        });

        // Aplicar el límite diario también a los deportes personalizados
        bloquearEntrenamientos();

    } catch (error) {
        console.error("Error al mostrar deportes:", error);
        toast("No se pudieron cargar los deportes guardados.");
    }
}

// ==========================================
// ELIMINAR DEPORTE
// ==========================================

async function eliminarEntrenamiento(id) {
    if (!currentUser) return;

    const confirmar = confirm(
        "¿Deseas eliminar este deporte?"
    );

    if (!confirmar) {
        toast("No se eliminó el deporte.");
        return;
    }

    try {
        const respuesta = await fetch(`/eliminar_deporte/${id}`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: currentUser.email
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || "No se pudo eliminar.");
        }

        await mostrarEntrenamientosPersonalizados();

        toast("Deporte eliminado correctamente.");

    } catch (error) {
        console.error(error);
        toast(error.message || "Error al eliminar el deporte.");
    }
}

// ==========================================
// BOTÓN AGREGAR OTRO DEPORTE
// ==========================================

function prepararBotonAgregar() {
    const grid = $("#workoutGrid");

    if (!grid || $("#addWorkoutBtn")) return;

    const boton = document.createElement("button");

    boton.id = "addWorkoutBtn";
    boton.className = "btn primary";
    boton.textContent = "+ Agregar otro deporte";

    boton.addEventListener("click", agregarOtroEntrenamiento);

    grid.parentElement.appendChild(boton);
}

prepararBotonAgregar();

// ==========================================
// FILTRAR ENTRENAMIENTOS
// ==========================================

$("#workoutFilters")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-filter]");
    if (!btn) return;

    $$("#workoutFilters .filter").forEach(b => {
        b.classList.toggle("active", b === btn);
    });

    const grid = $("#workoutGrid");
    if (!grid) return;

    $$(".workout-card", grid).forEach(card => {
        card.hidden =
            btn.dataset.filter !== "Todos" &&
            card.dataset.category !== btn.dataset.filter;
    });

    bloquearEntrenamientos();
});

// ==========================================
// COMPLETAR ENTRENAMIENTO
// ==========================================

$("#workoutGrid")?.addEventListener("click", e => {
    const btn = e.target.closest(".start-workout");

    if (!btn || !currentUser) return;

    // Revisar el límite antes de permitir completar
    const sesionesAntes = contarSesionesHoy();

    if (sesionesAntes >= 5) {
        bloquearEntrenamientos();
        toast("¡Ya completaste tus 5 sesiones de hoy! Vuelve mañana. 🏆");
        return;
    }

    const card = btn.closest(".workout-card");
    if (!card) return;

    if (
        btn.dataset.processing === "yes" ||
        btn.dataset.completed === "yes" ||
        btn.disabled
    ) return;

    const title = $("h3", card)?.textContent.trim() || "Entrenamiento";

    const durationText = $(".workout-meta", card)?.textContent || "20";

    const duration = parseInt(
        durationText.match(/\d+/)?.[0] || "20",
        10
    );

    const confirmado = confirm(
        `¿Deseas marcar "${title}" como entrenamiento completado?`
    );

    if (!confirmado) return;

    btn.dataset.processing = "yes";

    const hoy = obtenerFecha();
    const datosAnteriores = JSON.stringify(currentUser);

    currentUser.stats.workouts++;
    currentUser.stats.minutes += duration;
    currentUser.stats.calories += duration * 5;

    currentUser.workoutHistory.push({
        titulo: title,
        duracion: duration,
        fecha: hoy
    });

    registrarEntrenamientoCompletado();

    const retoCompletado = comprobarRetoSemanal();

    if (!guardarUsuario()) {
        currentUser = prepararUsuario(JSON.parse(datosAnteriores));
        btn.dataset.processing = "no";
        updateProfile();
        return;
    }

    btn.dataset.completed = "yes";
    btn.dataset.processing = "no";
    btn.textContent = "¡Completado!";

    const totalHoy = contarSesionesHoy();

    // Al llegar a cinco, bloquear los demás botones
    if (totalHoy >= 5) {
        bloquearEntrenamientos();
    }

    updateProfile();

    if (retoCompletado) {
        toast("🏆 ¡Felicidades! Completaste tu reto de 5 ejercicios.");
    } else if (totalHoy >= 5) {
        toast("¡Completaste tus 5 sesiones de hoy! Vuelve mañana. 🔥");
    } else {
        toast(
            `¡Entrenamiento completado! Llevas ${totalHoy} de 5 sesiones hoy.`
        );
    }
});

// ==========================================
// MAPA
// ==========================================

const findPlacesBtn = $("#findPlacesBtn");

// ==========================================
// CALCULAR DISTANCIA
// ==========================================

function calcularDistancia(lat1, lon1, lat2, lon2) {
    const radioTierra = 6371;

    const diferenciaLat = (lat2 - lat1) * Math.PI / 180;
    const diferenciaLon = (lon2 - lon1) * Math.PI / 180;

    const a =
        Math.sin(diferenciaLat / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) *
        Math.cos(lat2 * Math.PI / 180) *
        Math.sin(diferenciaLon / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return radioTierra * c;
}

// ==========================================
// CALCULAR TIEMPO CAMINANDO
// ==========================================

function calcularTiempo(distancia) {
    const velocidadCaminando = 4.5;
    const distanciaAproximada = distancia * 1.3;

    const minutos =
        (distanciaAproximada / velocidadCaminando) * 60;

    if (minutos < 1) return "Menos de 1 minuto";

    if (minutos < 60) {
        return `${Math.ceil(minutos)} minutos aproximadamente`;
    }

    const horas = Math.floor(minutos / 60);
    const minutosRestantes = Math.ceil(minutos % 60);

    return `${horas} h ${minutosRestantes} min aproximadamente`;
}

// ==========================================
// GOOGLE MAPS
// ==========================================

function obtenerRutaGoogle(lat, lon) {
    if (!ubicacionUsuario) return "#";

    const origen = `${ubicacionUsuario.lat},${ubicacionUsuario.lon}`;
    const destino = `${lat},${lon}`;

    return (
        "https://www.google.com/maps/dir/?api=1" +
        `&origin=${origen}` +
        `&destination=${destino}` +
        "&travelmode=walking"
    );
}

// ==========================================
// SELECCIONAR LUGAR
// ==========================================

function seleccionarLugar(lat, lon, nombre, marcador) {
    if (!ubicacionUsuario || !sportsMap) return;

    const distancia = calcularDistancia(
        ubicacionUsuario.lat,
        ubicacionUsuario.lon,
        lat,
        lon
    );

    const tiempo = calcularTiempo(distancia);

    sportsMap.setView([lat, lon], 17);

    if (marcador) marcador.openPopup();

    if (rutaSeleccionada) {
        sportsMap.removeLayer(rutaSeleccionada);
    }

    rutaSeleccionada = L.polyline(
        [
            [ubicacionUsuario.lat, ubicacionUsuario.lon],
            [lat, lon]
        ],
        {
            color: "#63e64d",
            weight: 4,
            dashArray: "8, 8"
        }
    ).addTo(sportsMap);

    const mensaje = $("#locationMessage");

    if (mensaje) {
        mensaje.textContent =
            `${nombre}: ${distancia.toFixed(2)} km en línea recta. ` +
            `Tiempo estimado a pie: ${tiempo}.`;
    }

    const lista = $("#placesList");
    let informacion = $("#selectedPlaceInfo");

    if (!informacion && lista) {
        informacion = document.createElement("div");
        informacion.id = "selectedPlaceInfo";
        informacion.className = "nearby-place";
        lista.prepend(informacion);
    }

    if (informacion) {
        informacion.replaceChildren();

        const titulo = document.createElement("strong");
        titulo.textContent = `📍 ${nombre}`;

        const distanciaTexto = document.createElement("p");
        distanciaTexto.textContent =
            `Distancia en línea recta: ${distancia.toFixed(2)} km`;

        const tiempoTexto = document.createElement("small");
        tiempoTexto.textContent =
            `🚶 Tiempo estimado caminando: ${tiempo}`;

        const boton = document.createElement("button");
        boton.className = "btn primary";
        boton.textContent = "Cómo llegar con Google Maps";

        boton.addEventListener("click", () => {
            window.open(
                obtenerRutaGoogle(lat, lon),
                "_blank",
                "noopener,noreferrer"
            );
        });

        informacion.append(titulo, distanciaTexto, tiempoTexto, boton);
    }
}

// ==========================================
// INICIAR MAPA
// ==========================================

function iniciarMapa(lat, lon) {
    if (typeof L === "undefined") {
        throw new Error("No se pudo cargar Leaflet.");
    }

    const contenedor = $("#sportsMap");

    if (!contenedor) {
        throw new Error("No se encontró el espacio del mapa.");
    }

    if (!sportsMap) {
        sportsMap = L.map("sportsMap").setView([lat, lon], 14);

        L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                attribution: "&copy; OpenStreetMap contributors",
                maxZoom: 19
            }
        ).addTo(sportsMap);
    }

    sportsMap.setView([lat, lon], 14);

    if (userMarker) userMarker.remove();

    userMarker = L.marker([lat, lon])
        .addTo(sportsMap)
        .bindPopup("📍 Tu ubicación actual")
        .openPopup();

    setTimeout(() => sportsMap.invalidateSize(), 200);
}

// ==========================================
// BUSCAR LUGARES CERCANOS
// ==========================================

async function buscarLugaresCercanos() {
    const mensaje = $("#locationMessage");
    const lista = $("#placesList");

    if (!mensaje || !lista || !findPlacesBtn) {
        console.error("Faltan elementos del mapa en el HTML.");
        return;
    }

    if (!navigator.geolocation) {
        mensaje.textContent = "Tu navegador no permite consultar la ubicación.";
        return;
    }

    if (typeof L === "undefined") {
        mensaje.textContent = "No se pudo cargar Leaflet. Revisa tu conexión.";
        return;
    }

    findPlacesBtn.disabled = true;
    mensaje.textContent = "Solicitando permiso para consultar tu ubicación...";

    navigator.geolocation.getCurrentPosition(
        async function(posicion) {
            const lat = posicion.coords.latitude;
            const lon = posicion.coords.longitude;

            ubicacionUsuario = { lat, lon };

            try {
                iniciarMapa(lat, lon);

                if (rutaSeleccionada) {
                    sportsMap.removeLayer(rutaSeleccionada);
                    rutaSeleccionada = null;
                }

                mensaje.textContent = "Buscando lugares deportivos cercanos...";
                lista.replaceChildren();

                const consulta = `
                    [out:json][timeout:25];
                    (
                      node(around:5000,${lat},${lon})["amenity"="gym"];
                      way(around:5000,${lat},${lon})["amenity"="gym"];
                      relation(around:5000,${lat},${lon})["amenity"="gym"];

                      node(around:5000,${lat},${lon})["leisure"~"sports_centre|fitness_centre|pitch|park"];
                      way(around:5000,${lat},${lon})["leisure"~"sports_centre|fitness_centre|pitch|park"];
                      relation(around:5000,${lat},${lon})["leisure"~"sports_centre|fitness_centre|pitch|park"];
                    );
                    out center tags;
                `;

                const respuesta = await fetch(
                    "https://overpass-api.de/api/interpreter",
                    {
                        method: "POST",
                        body: consulta
                    }
                );

                if (!respuesta.ok) {
                    throw new Error("Error al consultar los lugares.");
                }

                const datos = await respuesta.json();

                placeMarkers.forEach(marcador => marcador.remove());
                placeMarkers = [];

                const lugares = datos.elements || [];
                let encontrados = 0;

                lugares.forEach(lugar => {
                    const lugarLat = lugar.lat ?? lugar.center?.lat;
                    const lugarLon = lugar.lon ?? lugar.center?.lon;

                    if (lugarLat == null || lugarLon == null) return;

                    const nombre = lugar.tags?.name || "Lugar deportivo";

                    const tipo =
                        lugar.tags?.leisure ||
                        lugar.tags?.amenity ||
                        "Espacio deportivo";

                    const distancia = calcularDistancia(
                        lat,
                        lon,
                        lugarLat,
                        lugarLon
                    );

                    const tiempo = calcularTiempo(distancia);

                    const marcador = L.marker([lugarLat, lugarLon])
                        .addTo(sportsMap);

                    const popup = document.createElement("div");

                    const tituloPopup = document.createElement("strong");
                    tituloPopup.textContent = nombre;

                    const tipoPopup = document.createElement("p");
                    tipoPopup.textContent = tipo;

                    const distanciaPopup = document.createElement("p");
                    distanciaPopup.textContent =
                        `${distancia.toFixed(2)} km en línea recta`;

                    const tiempoPopup = document.createElement("p");
                    tiempoPopup.textContent = `🚶 ${tiempo}`;

                    const botonPopup = document.createElement("button");
                    botonPopup.textContent = "Ver cómo llegar";
                    botonPopup.className = "btn primary";

                    botonPopup.addEventListener("click", () => {
                        window.open(
                            obtenerRutaGoogle(lugarLat, lugarLon),
                            "_blank",
                            "noopener,noreferrer"
                        );
                    });

                    popup.append(
                        tituloPopup,
                        tipoPopup,
                        distanciaPopup,
                        tiempoPopup,
                        botonPopup
                    );

                    marcador.bindPopup(popup);
                    placeMarkers.push(marcador);

                    const elemento = document.createElement("div");
                    elemento.className = "nearby-place";

                    const titulo = document.createElement("strong");
                    titulo.textContent = nombre;

                    const categoria = document.createElement("small");
                    categoria.textContent = tipo;

                    const distanciaTexto = document.createElement("small");
                    distanciaTexto.textContent =
                        `📏 ${distancia.toFixed(2)} km en línea recta`;

                    const tiempoTexto = document.createElement("small");
                    tiempoTexto.textContent = `🚶 ${tiempo}`;

                    elemento.append(
                        titulo,
                        categoria,
                        distanciaTexto,
                        tiempoTexto
                    );

                    elemento.addEventListener("click", () => {
                        seleccionarLugar(
                            lugarLat,
                            lugarLon,
                            nombre,
                            marcador
                        );
                    });

                    lista.appendChild(elemento);
                    encontrados++;
                });

                if (encontrados === 0) {
                    mensaje.textContent =
                        "No encontramos lugares registrados cerca de ti.";

                    lista.textContent = "Intenta nuevamente más tarde.";
                    return;
                }

                mensaje.textContent =
                    `Encontramos ${encontrados} lugares deportivos en un radio aproximado de 5 km. Selecciona uno para ver su información.`;

                const grupo = L.featureGroup([
                    userMarker,
                    ...placeMarkers
                ]);

                sportsMap.fitBounds(grupo.getBounds(), {
                    padding: [30, 30],
                    maxZoom: 15
                });

            } catch (error) {
                console.error("Error del mapa:", error);

                mensaje.textContent =
                    "No se pudieron cargar los lugares. Revisa tu conexión e inténtalo nuevamente.";

            } finally {
                findPlacesBtn.disabled = false;
            }
        },

        function(error) {
            const mensajes = {
                1: "No se concedió permiso para consultar tu ubicación.",
                2: "No se pudo obtener tu ubicación.",
                3: "La consulta de ubicación tardó demasiado."
            };

            mensaje.textContent =
                mensajes[error.code] || "Ocurrió un error con tu ubicación.";

            findPlacesBtn.disabled = false;
        },

        {
            enableHighAccuracy: true,
            timeout: 20000,
            maximumAge: 0
        }
    );
}

// ==========================================
// BOTÓN DEL MAPA
// ==========================================

if (findPlacesBtn) {
    findPlacesBtn.addEventListener("click", buscarLugaresCercanos);
} else {
    console.error("No se encontró el botón findPlacesBtn.");
}

// ==========================================
// RECUPERAR SESIÓN
// ==========================================

const sesionActiva = sessionStorage.getItem("activateLoggedIn");
const correoSesion = sessionStorage.getItem("activateEmail");

if (sesionActiva === "yes" && correoSesion) {
    currentUser = cargarUsuario(correoSesion);

    if (currentUser) {
        goToApp();
    } else {
        sessionStorage.removeItem("activateLoggedIn");
        sessionStorage.removeItem("activateEmail");

        ocultarPlataforma();
        showScreen("login");
    }
} else {
    ocultarPlataforma();
    showScreen("login");
}