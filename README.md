# A la par

App para entrenar con tu hermano o amigos, cada uno a la par. Celular primero, tranquila y simple.
El sistema visual está en [DISENO.md](DISENO.md).

**Abrirla:** https://pabloagar.github.io/a-la-par/

## Instalarla en el celular

- **iPhone:** ábrela en Safari, toca Compartir y luego "Agregar a inicio".
- **Android:** ábrela en Chrome, toca el menú (tres puntos) y luego "Instalar app" o "Agregar a la pantalla principal".

Queda con su ícono, se abre a pantalla completa y funciona sin internet.

## Publicar cambios

Cada cambio que se sube a `main` se publica solo (GitHub Actions, `.github/workflows/publicar.yml`).
La URL y la publishable key de Supabase están como variables del repositorio.

## Probarla en el computador

```
npm install
npm run dev
```

Abre http://localhost:5173 (idealmente con la vista de celular del navegador).

## Probarla en el celular (misma red Wi‑Fi)

```
npm run dev -- --host
```

Abre en el celular la dirección "Network" que aparece (por ejemplo http://192.168.1.20:5173).
En esta forma de prueba no funcionan instalarla ni mantener la pantalla encendida: eso
requiere publicarla con https (lo hacemos en la etapa de publicación).

## Qué hay hoy (etapa 1)

- Bienvenida con tu nombre y meta semanal.
- Rutinas propias: ejercicios, series y repeticiones.
- Entrenar con rutina o libre, con reloj: descanso entre series, cronómetro, intervalos o sin reloj.
- Cada serie viene con el peso de la última vez; se marca con un toque. Si cambias el peso de
  una serie, las siguientes se ajustan solas.
- Resumen al terminar, donde se puede corregir todo, y guardar un entrenamiento libre como rutina.
- Historial con calendario, y progreso por ejercicio.
- Meta semanal y racha de semanas cumplidas.
- Funciona sin internet. Los datos viven en el celular; en Ajustes se descarga una copia.

## Etapa 2: grupos (lista)

- Necesita un proyecto Supabase: corre `supabase/esquema.sql` en el SQL Editor y pon la URL y la
  publishable key en `.env.local` (ver `.env.example`). Sin eso, todo lo de grupos queda oculto.
- Grupos con link de invitación, rutinas del grupo, ver en vivo cómo va cada uno y las rachas.
- Lo compartido es mínimo: nombre, meta, racha y el avance mientras entrenan juntos.
  El historial de series sigue en cada celular.
- `supabase/limpiar-pruebas.sql` borra los usuarios de prueba antes de usarla de verdad.

## Etapa 3: reloj compartido (lista)

- Al empezar con un grupo: "Cada uno el suyo" (gimnasio) o "El mismo para todos" (videollamada).
- Compartido: si alguien inicia, pausa o reinicia, cambia para todos. Quien se une tarde ve el mismo tiempo.
- Se guarda "cuándo partió" con la hora del servidor (`server_now`, en `supabase/etapa3.sql`);
  cada celular lo traduce a su hora. Sin esa función, usa la hora del celular.

## Qué viene

- Ideas futuras: récords personales, vincular la cuenta para cambiar de celular sin perder los grupos.

## Estructura

- `src/data/db.ts`: qué se guarda (IndexedDB con Dexie).
- `src/data/actions.ts`: acciones (empezar, marcar serie, corregir, terminar).
- `src/data/stats.ts`: rachas, semanas y progreso.
- `src/lib/clock.ts`: el reloj se guarda como "cuándo partió", no como segundos; así después se sincroniza sin desfase.
- `src/screens/`: pantallas. `src/components/`: piezas reutilizables.
