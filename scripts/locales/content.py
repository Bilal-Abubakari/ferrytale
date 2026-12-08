# Shared failure / rule messages (English -> fr, es). Used for level constraints and generated puzzles.
MSG = {
"The wolf chases the goat when nobody is watching!": ("Le loup poursuit la chèvre dès que personne ne regarde !","¡El lobo persigue a la cabra cuando nadie mira!"),
"The crow pecks the corn when no one is on guard.": ("Le corbeau picore le maïs quand personne ne monte la garde.","El cuervo picotea el maíz cuando nadie vigila."),
"Left alone, the goat munches the cabbage.": ("Laissée seule, la chèvre dévore le chou.","Si se queda sola, la cabra se come la col."),
"The wolf chases Little Tam around the field! Only the farmer can calm it.": ("Le loup poursuit Little Tam dans le champ ! Seul le fermier peut le calmer.","¡El lobo persigue a Little Tam por el campo! Solo el granjero puede calmarlo."),
"Biscuit and the wolf start a barking match!": ("Biscuit et le loup se lancent dans un concours d’aboiements !","¡Biscuit y el lobo empiezan un concurso de ladridos!"),
"The fox chases the chicken in circles!": ("Le renard fait tourner la poule en rond !","¡El zorro persigue a la gallina en círculos!"),
"The chicken pecks up all the corn.": ("La poule picore tout le maïs.","La gallina se come todo el maíz."),
"Biscuit chases the fox around the barn!": ("Biscuit poursuit le renard autour de la grange !","¡Biscuit persigue al zorro alrededor del granero!"),
"The goat gobbles up the corn.": ("La chèvre engloutit le maïs.","La cabra se zampa el maíz."),
"The goat nibbles the straw right out of Mister Straw!": ("La chèvre grignote toute la paille de Mister Straw !","¡La cabra mordisquea la paja de Mister Straw!"),
"Biscuit chases Pepper up a tree!": ("Biscuit fait grimper Pepper dans un arbre !","¡Biscuit persigue a Pepper hasta lo alto de un árbol!"),
"Pepper chases the mouse into its hole!": ("Pepper chasse la souris jusque dans son trou !","¡Pepper persigue al ratón hasta su agujero!"),
"Biscuit herds the goat into the pond!": ("Biscuit pousse la chèvre dans la mare !","¡Biscuit empuja a la cabra al estanque!"),
"The mouse nibbles the cheese.": ("La souris grignote le fromage.","El ratón mordisquea el queso."),
"The gull swoops in and steals a fish!": ("La mouette pique et vole un poisson !","¡La gaviota se lanza y roba un pez!"),
"Biscuit chases Pepper around the dock!": ("Biscuit poursuit Pepper tout autour du quai !","¡Biscuit persigue a Pepper por todo el muelle!"),
"Pepper helps herself to the fish basket.": ("Pepper se sert dans le panier de poissons.","Pepper se sirve del cesto de pescado."),
"When witches outnumber the villagers, poof: frogs!": ("Quand les sorcières sont plus nombreuses que les villageois, pouf : des grenouilles !","Cuando las brujas superan a los aldeanos, ¡puf: ranas!"),
"No lady stays with another lord unless her own partner is there. Cue the royal sulk!": ("Aucune dame ne reste avec un autre seigneur sans son propre partenaire. Place à la bouderie royale !","Ninguna dama se queda con otro señor si su pareja no está. ¡Llega el berrinche real!"),
"No one stays with another’s partner unless their own is there. Cue the royal sulk!": ("Personne ne reste avec le partenaire d’un autre sans le sien. Place à la bouderie royale !","Nadie se queda con la pareja de otro si la suya no está. ¡Llega el berrinche real!"),
"Sly the thief makes mischief unless Officer Bly keeps watch!": ("Sly le voleur fait des bêtises si l’agente Bly ne le surveille pas !","¡Sly el ladrón hace de las suyas si la agente Bly no vigila!"),
"Papa Rui can't stay with the girls unless Mama Lua is there.": ("Papa Rui ne peut pas rester avec les filles sans Maman Lua.","Papá Rui no puede quedarse con las niñas si Mamá Lua no está."),
"Mama Lua can't stay with the boys unless Papa Rui is there.": ("Maman Lua ne peut pas rester avec les garçons sans Papa Rui.","Mamá Lua no puede quedarse con los niños si Papá Rui no está."),
"Mango gobbles up all the bananas.": ("Mango engloutit toutes les bananes.","Mango se zampa todos los plátanos."),
"Biscuit chases Pepper around the willow tree!": ("Biscuit poursuit Pepper autour du saule !","¡Biscuit persigue a Pepper alrededor del sauce!"),
"The current sweeps the boat onto Gull Rock!": ("Le courant emporte le bateau sur le Rocher aux Mouettes !","¡La corriente arrastra el bote al Peñón de las Gaviotas!"),
"With no villager to steer, the current sweeps the boat to Palm Key!": ("Sans villageois pour diriger, le courant emporte le bateau vers l’Îlot aux Palmiers !","Sin un aldeano al timón, ¡la corriente arrastra el bote al Cayo de las Palmeras!"),
"The lantern burned out mid-river!": ("La lanterne s’est éteinte au milieu de la rivière !","¡El farol se apagó en mitad del río!"),
}
for m in (7,10,13,15,17,19,23,29,30):
    MSG[f"The lantern only lasts {m} minutes. It burned out mid-river!"] = (f"La lanterne ne dure que {m} minutes. Elle s’est éteinte au milieu de la rivière !", f"El farol solo dura {m} minutos. ¡Se apagó en mitad del río!")

PLACES = {"Gull Rock": ("le Rocher aux Mouettes","el Peñón de las Gaviotas"), "Palm Key": ("l’Îlot aux Palmiers","el Cayo de las Palmeras"), "Swan Island": ("l’île aux Cygnes","la Isla de los Cisnes")}

WORLDS = {
1: (("Le Bac des Prés","Campagne ensoleillée","Duos à surveiller"),("El Ferri del Prado","Campiña soleada","Parejas sin vigilar")),
2: (("Le Port des Poids Lourds","Village de pêcheurs","Limites de poids"),("El Puerto de los Pesos Pesados","Pueblo pesquero","Límites de peso")),
3: (("Le Bayou des Sorcières","Marais brumeux et lucioles","Supériorité numérique"),("El Pantano de las Brujas","Pantano brumoso con luciérnagas","Superioridad numérica")),
4: (("Les Couples du Château","Douves médiévales","Couples jaloux"),("Las Parejas del Castillo","Foso medieval","Parejas celosas")),
5: (("Les Rapides en Famille","Rivière de la jungle","Règles de surveillance"),("Los Rápidos en Familia","Río de la selva","Reglas de vigilancia")),
6: (("La Nuit des Lanternes","Rivière au clair de lune","Temps limité"),("La Noche de los Faroles","Río a la luz de la luna","Tiempo limitado")),
7: (("Le Delta des Tempêtes","Archipel orageux","Îles, courants et deux bateaux"),("El Delta de las Tormentas","Archipiélago tormentoso","Islas, corrientes y dos botes")),
}
WORLD_SHORT = {1:("du Pré","del Prado"),2:("du Port","del Puerto"),3:("du Bayou","del Pantano"),4:("du Château","del Castillo"),5:("des Rapides","de los Rápidos"),6:("des Lanternes","de los Faroles"),7:("de la Tempête","de la Tormenta")}

GENERATED_TITLES = {
'Barnyard Shuffle':("Remue-ménage à la ferme","Lío en la granja"),'Field Day':("Journée aux champs","Día de campo"),'The Long Way Round':("Le grand détour","El camino largo"),
'Mischief Makers':("Les chenapans","Los traviesos"),'Harvest Run':("La course des moissons","La carrera de la cosecha"),
'Heavy Seas':("Grosse mer","Mar gruesa"),'Ballast Trouble':("Problèmes de lest","Problemas de lastre"),'Low in the Water':("À fleur d’eau","A ras del agua"),
'Packing Light':("Voyager léger","Equipaje ligero"),'Dock to Dock':("De quai en quai","De muelle en muelle"),
'Bog of Broomsticks':("La tourbière aux balais","La ciénaga de las escobas"),'Will-o’-the-Wisp':("Feu follet","Fuego fatuo"),'Cauldron Crossing':("La traversée du chaudron","El cruce del caldero"),
'Swamp Lights':("Lumières du marais","Luces del pantano"),'Hex and the River':("Le sort et la rivière","El hechizo y el río"),
'Courtly Manners':("Bonnes manières de cour","Modales de la corte"),'The Jealous Moat':("Les douves jalouses","El foso celoso"),'A Royal Fuss':("Une histoire royale","Un lío real"),
'Ballroom Ferry':("Le bac du bal","El ferri del baile"),'Crowns Ahoy':("Couronnes en vue","¡Coronas a la vista!"),
'Last Light':("Dernière lueur","Última luz"),'Paper Moons':("Lunes de papier","Lunas de papel"),'Wick and Willow':("Mèche et saule","Mecha y sauce"),
'Before Dawn':("Avant l’aube","Antes del alba"),'Glow Across':("Lueur sur l’eau","Brillo en el agua"),
}

ACH = {
'first-crossing':(("Première traversée","Gagnez votre premier niveau."),("Primer cruce","Gana tu primer nivel.")),
'oops':(("Apprendre à la dure","Ratez une traversée. Ça arrive à tous les passeurs."),("Aprender por las malas","Falla un cruce. Le pasa a todo barquero.")),
'perfectionist':(("Perfectionniste","Terminez 10 niveaux en exactement le par."),("Perfeccionista","Termina 10 niveles con exactamente el par.")),
'flawless':(("Sans faute","Gagnez 5 niveaux sans indice, annulation ni échec."),("Impecable","Gana 5 niveles sin pistas, deshacer ni fallos.")),
'stars-30':(("Des étoiles plein les yeux","Récoltez 30 étoiles."),("Deslumbrado","Consigue 30 estrellas.")),
'stars-100':(("Constellation","Récoltez 100 étoiles."),("Constelación","Consigue 100 estrellas.")),
'stars-210':(("Toutes les étoiles du ciel","Récoltez les 210 étoiles."),("Todas las estrellas del cielo","Consigue las 210 estrellas.")),
'no-frogs':(("Pas de grenouilles aujourd’hui","Terminez tous les niveaux du Bayou sans un seul échec."),("Hoy no hay ranas","Termina todos los niveles del Pantano sin un solo fallo.")),
'ribbit':(("Croâ","Soyez changé en grenouille 5 fois."),("Croac","Conviértete en rana 5 veces.")),
'glub':(("Glou glou","Coulez le bateau."),("Glu glu","Hunde el bote.")),
'drama':(("Drame royal","Provoquez 3 bouderies royales."),("Drama real","Provoca 3 berrinches reales.")),
'lights-out':(("Plus de lumière","Laissez la lanterne s’éteindre."),("Se apagó la luz","Deja que se apague el farol.")),
'meadow-stars':(("Pré doré","3 étoiles sur chaque niveau du Pré."),("Prado dorado","3 estrellas en cada nivel del Prado.")),
'storm-stars':(("L’œil de la tempête","3 étoiles sur chaque niveau du Delta des Tempêtes."),("El ojo de la tormenta","3 estrellas en cada nivel del Delta de las Tormentas.")),
'expert-10':(("Passeur expert","Gagnez 10 niveaux en Expert."),("Barquero experto","Gana 10 niveles en Experto.")),
'speed':(("Bac express","Gagnez un niveau en moins de 20 secondes."),("Ferri exprés","Gana un nivel en menos de 20 segundos.")),
'no-hints':(("Par soi-même","Gagnez 25 niveaux sans indice."),("Por mi cuenta","Gana 25 niveles sin usar pistas.")),
'all-70':(("Toutes les traversées","Terminez les 70 niveaux."),("Todos los cruces","Termina los 70 niveles.")),
'daily-1':(("Bac quotidien","Résolvez votre premier défi du jour."),("Ferri diario","Resuelve tu primer reto diario.")),
'daily-30':(("Passager régulier","Résolvez 30 défis du jour."),("Pasajero habitual","Resuelve 30 retos diarios.")),
'streak-7':(("Une semaine sur l’eau","Atteignez une série de 7 jours."),("Una semana en el agua","Alcanza una racha de 7 días.")),
'streak-30':(("Inarrêtable","Atteignez une série de 30 jours."),("Imparable","Alcanza una racha de 30 días.")),
'time-attack':(("Contre la montre","Terminez une course contre-la-montre."),("Contra el reloj","Termina una contrarreloj.")),
'run-10k':(("Dix mille","Marquez 10 000 points en une course contre-la-montre."),("Diez mil","Consigue 10.000 puntos en una contrarreloj.")),
'share':(("Montrer et raconter","Partagez un résultat du défi du jour."),("Para presumir","Comparte un resultado del reto diario.")),
'friend':(("Compagnon d’équipage","Ajoutez un ami avec son code."),("Compañero de tripulación","Añade a un amigo con su código.")),
}

COS = {
'boat.classic':("Couleurs du monde","Colores del mundo"),'boat.cherry':("Rouge cerise","Rojo cereza"),'boat.mint':("Rêve de menthe","Sueño de menta"),
'boat.sunset':("Coucher de soleil","Atardecer"),'boat.midnight':("Minuit","Medianoche"),'boat.gold':("Péniche dorée","Barcaza dorada"),
'flag.none':("Pas de drapeau","Sin bandera"),'flag.pennant':("Fanion soleil","Banderín soleado"),'flag.sea':("Rayures marines","Rayas marineras"),
'flag.forest':("Forêt","Bosque"),'flag.royal':("Royal","Real"),'flag.rainbow':("Arc-en-ciel","Arcoíris"),
'hat.none':("Leur propre chapeau","Su propio sombrero"),'hat.captain':("Casquette de capitaine","Gorra de capitán"),'hat.sou':("Suroît","Sueste"),
'hat.top':("Haut-de-forme","Sombrero de copa"),'hat.crown':("Couronne","Corona"),'hat.witch':("Chapeau de sorcière","Sombrero de bruja"),
}
