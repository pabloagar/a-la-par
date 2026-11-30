# A la par — sistema visual

App para entrenar con tu hermano o amigos, cada uno a la par del otro.
Brief: simpleza ante todo, visualmente tranquila, que traiga paz y no caos. Celular primero.

## Idea central

El entrenamiento como respiración: trabajo y pausa. La app se parece a un lago temprano
en la mañana: niebla clara, agua quieta, piedra. Nada grita. Una sola cosa por pantalla.

Lo memorable (el único lugar con "audacia"): el reloj. Números grandes y livianos dentro de
un anillo delgado que se llena lento, como una respiración. Todo lo demás es silencioso.

## Color

| Nombre  | Claro     | Oscuro    | Uso |
|---------|-----------|-----------|-----|
| Niebla  | `#EDF1F2` | `#131B20` | Fondo |
| Agua    | `#F7F9F9` | `#1A242A` | Superficies (hojas, filas activas) |
| Pizarra | `#22313B` | `#DCE4E7` | Texto principal |
| Piedra  | `#6B7B84` | `#8D9BA3` | Texto secundario, bordes suaves |
| Lago    | `#3E6E80` | `#7FA9B8` | Acción principal, anillo del reloj |
| Musgo   | `#6F8F74` | `#8FB094` | Serie cumplida, meta cumplida |

Sin rojo. Sin badges. Sin contadores llamativos. Los errores se dicen con palabras, en Pizarra.

## Tipografía

- **Red Hat Display** (300/400/500): números grandes del reloj y pesos, títulos de pantalla.
  Liviana en tamaños grandes = calma.
- **Red Hat Text** (400/500): todo el resto.
- Números siempre tabulares para que el reloj no "baile".
- Escala: 13 / 15 / 17 / 22 / 30 / 72 (reloj). Interlineado 1.5 en texto.
- Sin mayúsculas sostenidas, sin etiquetas sobre títulos, sin cursivas de acento.

## Layout

Una columna, alineada a la izquierda, márgenes de 24px, mucho aire vertical.
Las listas se separan con espacio, no con cajas. Sólo lo accionable tiene superficie.

```
Inicio                     Entrenando
┌──────────────────────┐   ┌──────────────────────┐
│ Hola, Pablo          │   │  ‹  Pecho y tríceps   │
│                      │   │                      │
│ Esta semana          │   │       ╭──────╮       │
│ ● ●  ○   1 de 2      │   │       │ 1:24 │       │  ← anillo que se llena
│                      │   │       ╰──────╯       │
│ ┌──────────────────┐ │   │      descanso         │
│ │    Entrenar      │ │   │                      │
│ └──────────────────┘ │   │ Press banca          │
│                      │   │ 40 kg × 10      ◯    │
│ Tus rutinas          │   │ 40 kg × 10      ◉    │
│ Pecho y tríceps      │   │ 40 kg × 8       ◯    │
│ Piernas              │   │                      │
│                      │   │ Tomás va en 2 de 3   │
├──────────────────────┤   │                      │
│ Inicio Historial Rut.│   │ [  Terminar  ]       │
└──────────────────────┘   └──────────────────────┘
```

## Principios

1. Una cosa a la vez. Si algo no ayuda en este momento, no aparece.
2. Un toque para lo común. La serie viene con el peso de la última vez; sólo se marca.
3. Movimiento sólo como respuesta: el círculo se llena al marcar, el reloj respira. Nada se anima solo.
4. Las rachas se muestran como puntos de semanas, no con fuegos ni trofeos.
5. Botones grandes (mínimo 48px), pensados para manos cansadas.

## Revisión contra lo genérico

- Se descartó el fondo crema con acento terracota (el default más común): se eligió niebla azul-gris.
- Se descartó la grilla de tarjetas idénticas con sombra: las listas respiran con espacio.
- Se descartó Inter/Manrope: Red Hat tiene un carácter más humano y números tabulares.
- Se descartó el emoji de fuego para rachas: puntos tranquilos por semana.
