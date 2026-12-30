/* Invented documents shown the first time, one set per language. */
globalThis.Samples = {
  en: [
    { name: "Opening a café.md", text: `---
status: In progress
opening: 2027-03-13
tags: [café, launch]
---
# Opening a neighbourhood café in ten weeks

A short plan to go from empty premises to the first cup served: what to decide, what it costs and what could go wrong.

The expensive part of opening late is not the rent, it is **missing spring**. So the plan is built around a fixed date and leaves out whatever can wait: ==we open with eight drinks and three things to eat==, nothing else.[^1]

## What comes first

The licence and the espresso machine set the pace. Everything else fits in the gaps.

\`\`\`mermaid
flowchart LR
  L[Licence] --> W[Building work] --> T[Menu tasting] --> O((Opening day))
  M[Espresso machine] --> T
\`\`\`

- [x] Sign the lease
- [x] Apply for the business licence
- [ ] Reserve the espresso machine
- [ ] Try the menu with twenty neighbours

> [!warning] The licence decides
> If it has not arrived by week 6, the opening moves. Do not order custom furniture until you have it.

## What it costs

| Item | Budget | Paid |
|---|---|---|
| Building work and wiring | €14,500 | €6,000 |
| Espresso machine and grinders | €11,200 | €0 |
| Furniture | €5,800 | €1,300 |
| First month of supplies | €2,500 | €0 |
| **Total** | **€34,000** | **€7,300** |

## How it should feel

> A place where they greet you by name the second time you walk in.

Light wood, low light in the afternoon and music you can talk over. The menu is handwritten and changes every month. For the base recipe, see [[Olive oil bread]].

### What we leave for later

1. Deliveries
2. Terrace
3. Coffee beans to take home

[^1]: A short menu means less waste and a team trained in one week.
` },
    { name: "Olive oil bread.md", text: `---
serves: 8
time: 3 hours
---
# Olive oil bread

Soft crumb, thin crust and only one bowl to wash. It takes an afternoon, most of it waiting.

## Ingredients

- 500 g strong flour
- 325 g lukewarm water
- 40 g olive oil
- 10 g salt
- 5 g dry yeast

## Steps

1. Mix everything except the salt and rest for **20 minutes**.
2. Add the salt and knead until the dough comes away from the bowl.
3. Cover and let it double in size, about two hours.
4. Shape, bake at **220 °C** for 30 minutes and cool on a rack.

> [!tip] How to tell it is done
> Tap the base with your knuckles: it should sound hollow.
` },
    { name: "Sort photos.md", text: `# Sort photos by date

A small script that sorts a folder of photos into one subfolder per month. It deletes nothing, it only moves files.

## Usage

\`\`\`bash
python sort_photos.py ~/Photos/inbox
\`\`\`

## The code

\`\`\`python
from datetime import datetime
from pathlib import Path
import sys

# Moves each photo to a folder named like 2026-05
folder = Path(sys.argv[1])
for photo in list(folder.glob("*.jpg")):
    date = datetime.fromtimestamp(photo.stat().st_mtime)
    target = folder / date.strftime("%Y-%m")
    target.mkdir(exist_ok=True)
    photo.rename(target / photo.name)
\`\`\`

> [!note] File date
> It uses the modification date (\`st_mtime\`), not the camera's EXIF data.
` },
  ],
  es: [
    { name: "Abrir una cafetería.md", text: `---
estado: En curso
apertura: 2027-03-13
tags: [cafetería, lanzamiento]
---
# Abrir una cafetería de barrio en diez semanas

Un plan corto para pasar de local vacío a primera taza servida, con lo que hay que decidir, lo que cuesta y lo que puede salir mal.

Lo más caro de abrir tarde no es el alquiler, sino **perder la primavera**. Por eso el plan ordena todo alrededor de una fecha fija y deja fuera lo que puede esperar: ==abrimos con ocho bebidas y tres cosas de comer==, nada más.[^1]

## Qué hacemos primero

La licencia y la máquina de espresso marcan el ritmo. Todo lo demás cabe en los huecos.

\`\`\`mermaid
flowchart LR
  L[Licencia] --> W[Obra] --> T[Prueba de carta] --> O((Apertura))
  M[Máquina de espresso] --> T
\`\`\`

- [x] Firmar el alquiler del local
- [x] Pedir la licencia de actividad
- [ ] Reservar la máquina de espresso
- [ ] Probar la carta con veinte vecinos

> [!warning] La licencia manda
> Si no llega antes de la semana 6, la apertura se mueve. No compres mobiliario a medida hasta tenerla.

## Cuánto cuesta

| Partida | Presupuesto | Pagado |
|---|---|---|
| Obra y electricidad | 14.500 € | 6.000 € |
| Máquina y molinos | 11.200 € | 0 € |
| Mobiliario | 5.800 € | 1.300 € |
| Primer mes de producto | 2.500 € | 0 € |
| **Total** | **34.000 €** | **7.300 €** |

## Cómo queremos que se sienta

> Un sitio donde te saludan por tu nombre la segunda vez que entras.

Madera clara, luz baja por la tarde y música que permita conversar. La carta se escribe a mano y cambia cada mes. Para el detalle de la receta base, mira [[Pan de aceite]].

### Lo que dejamos para después

1. Pedidos a domicilio
2. Terraza
3. Café en grano para llevar

[^1]: Una carta corta reduce la merma y permite formar al equipo en una semana.
` },
    { name: "Pan de aceite.md", text: `---
raciones: 8
tiempo: 3 horas
---
# Pan de aceite

Miga tierna, corteza fina y un solo cuenco para fregar. Se hace en una tarde, casi todo el rato esperando.

## Ingredientes

- 500 g de harina de fuerza
- 325 g de agua templada
- 40 g de aceite de oliva
- 10 g de sal
- 5 g de levadura seca

## Pasos

1. Mezcla todo menos la sal y deja reposar **20 minutos**.
2. Añade la sal y amasa hasta que la masa se despegue del cuenco.
3. Deja levar tapada hasta que doble su tamaño, unas dos horas.
4. Forma, hornea a **220 °C** durante 30 minutos y enfría sobre una rejilla.

> [!tip] Cómo saber si está hecho
> Golpea la base con los nudillos: tiene que sonar hueco.
` },
    { name: "Ordenar fotos.md", text: `# Ordenar fotos por fecha

Un script pequeño que reparte una carpeta de fotos en subcarpetas por mes. No borra nada: solo mueve.

## Uso

\`\`\`bash
python ordenar.py ~/Fotos/entrada
\`\`\`

## El código

\`\`\`python
from datetime import datetime
from pathlib import Path
import sys

# Mueve cada foto a una carpeta con formato 2026-05
carpeta = Path(sys.argv[1])
for foto in list(carpeta.glob("*.jpg")):
    fecha = datetime.fromtimestamp(foto.stat().st_mtime)
    destino = carpeta / fecha.strftime("%Y-%m")
    destino.mkdir(exist_ok=True)
    foto.rename(destino / foto.name)
\`\`\`

> [!note] Fecha del archivo
> Usa la fecha de modificación (\`st_mtime\`), no la de los datos EXIF de la cámara.
` },
  ],
};
