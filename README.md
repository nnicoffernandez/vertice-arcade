# Vértice Arcade

Plataforma web multijugador en tiempo real exclusivamente online, donde una computadora, notebook o Smart TV actúa como pantalla principal y hasta 8 teléfonos celulares (Android o iPhone) funcionan como controles inalámbricos mediante código de sala o código QR.

## Juegos Disponibles

1. **Mente Maestra (Trivia Multijugador)**:
   - 154 preguntas verificables en 8 categorías con dificultad Media, Difícil y Experta.
   - Puntaje por respuesta correcta, velocidad en milisegundos y racha, gráficos de distribución y podio final.

2. **Vértice Karts (Carreras Arcade Multijugador hasta 8 jugadores)**:
   - **Motor**: Simulación autoritativa en servidor a 30 Hz con renderizado fluido a 60 FPS en Phaser y audio sintetizado Web Audio API.
   - **4 Vehículos diferenciados**: *Velocista*, *Ágil*, *Tanque* y *Equilibrado*, con física, peso, proporciones y chasis propios.
   - **8 Corredores animales originales**: *Zorro*, *Gato*, *Conejo*, *Oso*, *Mapache*, *Panda*, *Perro* y *Pingüino*, integrados al volante con animaciones dinámicas.
   - **8 Colores de carrocería exclusivos por sala** con bloqueo automático y liberación al salir o expirar sesión.
   - **3 Circuitos completos**: *Costa Verde*, *Ciudad Neón* y *Montaña Extrema*, con atajos reales, rampas, pads de impulso, cajas de objetos, obstáculos y puntos de control ordenados anti-trampa.
   - **4 Objetos especiales**: *Turbo Nitro*, *Escudo Protector*, *Mancha de Aceite* y *Pulso de Impacto*.
   - **Derrape con Mini-Turbo** de 3 niveles de carga y controles táctiles horizontales multi-touch en el celular (`ACELERAR`, `FRENAR`, `DERRAPE`, `OBJETO` e `IZQUIERDA/DERECHA`).

---

## Opción 1: Ejecutar en tu Propia Computadora (Sin Google AI Studio)

1. Instalá **Node.js 22 (LTS o superior)** una única vez desde [nodejs.org](https://nodejs.org).
2. Descargá este proyecto en formato ZIP desde Google AI Studio y descomprimilo en una carpeta.
3. En Windows, hacé **doble clic en `abrir-pc.bat`** (instala todo la primera vez y abre `http://localhost:3000` automáticamente en tu navegador).
   *(En Mac o Linux, abrí la terminal en la carpeta y ejecutá `npm install && npm run dev`)*.

### Modo Laboratorio Local Multi-Cliente

Para probar varias conexiones reales al mismo tiempo desde una sola computadora:
- Abrí `http://localhost:3000/?multi=1` (o tocá **Laboratorio multi-cliente** en el pie de la portada).
- Creá la sala en la pantalla superior y cargá el código para conectar hasta **8 clientes móviles independientes reales** por Socket.IO.

---

## Opción 2: Publicar Gratis en Internet para Probar con Celulares Reales (Render Blueprint)

Google AI Studio bloquea con error 403/404 los accesos directos desde celulares externos por seguridad de su entorno de prueba. Con `render.yaml` podés publicar tu propia web pública gratuita en pocos clics:

1. **Subí el proyecto a GitHub**:
   - Creá un repositorio gratuito en [github.com](https://github.com) y subí la carpeta del proyecto (sin `node_modules`).
2. **Conectá a Render automáticamente con `render.yaml`**:
   - Entrá a [render.com](https://render.com) (plan gratuito).
   - Tocá **New + → Blueprint**, elegí tu repositorio de GitHub y confirmá **Apply**.
   - Render lee `render.yaml` y configura todo solo (`npm install --include=dev && npm run build` + `npm start`).
3. **Abrí tu web pública**:
   - En ~2 minutos te dará un enlace fijo que funciona en tu PC, Smart TV y hasta 8 celulares reales en simultáneo.
   *(Nota: en el plan gratuito de Render el servidor entra en reposo tras 15 minutos sin uso y tarda ~30–50 segundos en despertar la primera vez que lo abrís).*
