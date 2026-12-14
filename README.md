# Vértice Arcade

Plataforma web multijugador en tiempo real exclusivamente online, donde una computadora, notebook o Smart TV actúa como pantalla principal y hasta 8 teléfonos celulares (Android o iPhone) funcionan como controles inalámbricos mediante código de sala o código QR.

## Estado Actual del Desarrollo

- **Etapa 1 (Completada)**: Plataforma principal, estética Neo-Arcade Oscuro para TV, creación de salas online con código único y código QR funcional, ingreso desde celulares, límite estricto de 8 jugadores por sala, sistema de anfitrión y catálogo inicial.
- **Etapa 2 (Completada)**: Reconexión automática ante cortes de red, identificación persistente por token de sesión, recuperación tras recarga o cierre del navegador, control completo del anfitrión desde el celular (elegir juego, transferir anfitrión, bloquear sala, retirar jugadores, cerrar sala), transferencia determinista y limpieza automática de sesiones expiradas.
- **Etapa 3 (Completada)**: Arquitectura reutilizable de controles táctiles (`ControlSchema` y `ControlRenderer`), mando horizontal multi-touch de carreras (`KART_HORIZONTAL`), mando de trivia con bloqueo de respuesta (`TRIVIA_OPTIONS`), mando direccional de acción/combate (`ACTION_COMBAT`), feedback háptico seguro y probador en vivo conectado a la pantalla principal.
- **Etapa 4 — Parte 1 (En prueba)**: Videojuego completo **Mente Maestra (Trivia Multijugador estilo Kahoot)** con 154 preguntas verificables en 8 categorías, dificultad Media/Difícil/Experta, sistema anti-repetición por sala, puntuación por velocidad en milisegundos + rachas, gráficos de distribución en pantalla, audio sintetizado y podio final. Próximo: *Apex Karts*.

---

## Opción 1: Ejecutar en tu Propia Computadora (Sin Google AI Studio)

1. Instalá **Node.js 22 (LTS o superior)** una única vez desde [nodejs.org](https://nodejs.org).
2. Descargá este proyecto en formato ZIP desde Google AI Studio y descomprimilo en una carpeta.
3. En Windows, hacé **doble clic en `abrir-pc.bat`** (instala todo la primera vez y abre `http://localhost:3000` automáticamente en tu navegador).
   *(En Mac o Linux, abrí la terminal en la carpeta y ejecutá `npm install && npm run dev`)*.

---

## Opción 2: Publicar Gratis en Internet para Probar con Celulares Reales (Render Blueprint)

Google AI Studio bloquea con error 403/404 los accesos directos desde celulares externos por seguridad de su entorno de prueba. Con `render.yaml` podés publicar tu propia web pública gratuita en pocos clics:

1. **Subí el proyecto a GitHub**:
   - Creá un repositorio gratuito en [github.com](https://github.com) y subí la carpeta del proyecto (sin `node_modules`).
2. **Conectá a Render automáticamente con `render.yaml`**:
   - Entrá a [render.com](https://render.com) (plan gratuito).
   - Tocá **New + → Blueprint**, elegí tu repositorio de GitHub y confirmá **Apply**.
   - Render lee `render.yaml` y configura todo solo (sin escribir comandos).
3. **Abrí tu web pública**:
   - En ~2 minutos te dará un enlace fijo `https://vertice-arcade.onrender.com` (o similar) que funciona en tu PC, Smart TV y celulares sin errores 403/404.
   - Cada vez que actualices los archivos en GitHub, Render actualizará tu página automáticamente.
   *(Nota: en el plan gratuito de Render el servidor entra en reposo tras 15 minutos sin uso y tarda ~30–50 segundos en despertar la primera vez que lo abrís).*
