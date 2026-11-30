# FamilyWall

La agenda familiar y las listas (compra, tareas) de [FamilyWall](https://www.familywall.com), el organizador familiar, en Gladys Assistant: cuente las citas del día, reciba un aviso antes de un evento, añada «Leche» a la lista de la compra desde una escena.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **FamilyWall** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Correo electrónico** y **Contraseña**: los de su cuenta FamilyWall (Gladys guarda la contraseña como secreto).
- **Intervalo de actualización**: segundos entre dos lecturas de FamilyWall (5 minutos por defecto).
- **Horizonte de la agenda**: número de días contados en los «próximos eventos» (7 por defecto, 30 como máximo).
- **Aviso**: minutos antes de un evento con hora en que se activa el disparador «Evento próximo» (15 por defecto).
- **Idioma de los textos de los dispositivos**: idioma de los nombres de los dispositivos y de los textos que publican.

Guarde y haga clic en **Probar la conexión**: el mensaje indica la familia encontrada, el número de listas y de próximos eventos. El estado de la conexión se muestra en la parte superior de la pantalla.

FamilyWall no tiene API oficial: la integración usa la de su sitio web, como la aplicación web. Si FamilyWall la cambia, la integración puede dejar de funcionar hasta su actualización. Si su cuenta pertenece a varias familias, se lee la primera.

## Dispositivos

En la pestaña **Descubrimiento**, añada los dispositivos que le interesen:

- **Agenda** _(nombre de la familia)_: número de eventos de hoy, número de próximos eventos y el próximo evento en texto («mar 1 14:30 · Dentista»).
- **FamilyWall** _(nombre de la lista)_, uno por lista: artículos pendientes, total de artículos y lo que queda por hacer («Leche, Huevos (12)»).

Una lista creada en FamilyWall aparece en el Descubrimiento en la siguiente actualización (o con **Probar la conexión**).

## Escenas y paneles

**Disparadores de escena**

- **Artículo añadido a una lista de FamilyWall**: alguien añadió un artículo, desde la aplicación, la web o un asistente de voz. Filtro: la lista. Variables: el artículo, el nombre de la lista, el número de pendientes.
- **Artículo marcado en una lista de FamilyWall**: un artículo se compró o se hizo. Mismo filtro y variables.
- **Evento de FamilyWall próximo**: un evento empieza en _Aviso_ minutos (los eventos de todo el día se activan a medianoche). Filtro: con hora o todo el día. Variables: el evento, el lugar, la hora de inicio, los minutos restantes.

Los cambios se ven en cada actualización: un disparador puede llegar hasta un intervalo de actualización después del cambio. Los cambios que hace el propio Gladys (acciones abajo) no disparan nada, para evitar bucles.

**Acciones de escena**

- **Añadir un artículo a una lista de FamilyWall**: la lista y el artículo («Leche»). Resultados: el identificador del artículo y el número de pendientes.
- **Marcar un artículo de una lista de FamilyWall**: la lista y el artículo, sin importar mayúsculas ni acentos. Resultados: marcado o no, el artículo, el número de pendientes.
- **Actualizar FamilyWall**: lee FamilyWall ahora. Resultados: eventos de hoy, próximos eventos, próximo evento — útil para un anuncio matinal.

**Widget del panel**

**Resumen de FamilyWall**: eventos de hoy y próximos, las siguientes citas, una lista (la de la compra, o la elegida en los ajustes del widget) con un botón **Añadir** para escribir un artículo, y un botón **Actualizar**.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-familywall/issues).
