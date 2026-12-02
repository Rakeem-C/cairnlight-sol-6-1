// Cairnlight's authored world. Coordinates and IDs are shared by map, simulation and saves.
export const WORLD_SIZE = 520;
export const TONES = ['fire', 'ice', 'wind', 'memory'];
export const toneNames = { fire: 'Kindle', ice: 'Rime', wind: 'Gale', memory: 'Remembrance' };
const hill = (x, z, cx, cz, radius, amplitude) => amplitude * Math.exp(-((x-cx)**2 + (z-cz)**2)/(radius*radius));
export function heightAt(x, z, phase = 0) {
  let h = 8 + 3.2*Math.sin(x*.018)*Math.cos(z*.012) + 2.1*Math.sin((x+z)*.026);
  h += hill(x,z,-220,145,49,66) + hill(x,z,-310,-150,120,89);
  h += hill(x,z,205,-155,105,39) + hill(x,z,305,-345,100,55);
  h += hill(x,z,80,-340,130,22) + hill(x,z,350,95,90,16);
  h -= hill(x,z,170,245,90,4) + hill(x,z,10,80,70,4);
  const home = Math.exp(-((x+250)**2+(z-260)**2)/(57*57));
  h = h*(1-home) + 5*home;
  // Smoothly beach out at the world's perimeter; no abrupt collision walls.
  const shore = Math.max(Math.abs(x),Math.abs(z));
  h -= Math.max(0, shore-445)*.45;
  // The Fen is actual low terrain beneath the shared -2.8 water plane.
  // Its inhabited causeway stays dry while the caravan and dusk herd use different shores.
  h -= 20 * Math.exp(-((x-160)**2/(74*74)+(z-245)**2/(63*63)));
  h += hill(x,z,140,285,31,17);
  if(x>175&&x<490){
    const riverZ=245+32*Math.sin((x-160)*.012)-(x-160)*.15;
    const reach=Math.min(1,(x-175)/30,(490-x)/20);
    h -= 17*Math.max(0,reach)*Math.exp(-(((z-riverZ)/19)**2));
  }
  if (phase) h += hill(x,z,15,-30,85,6) + hill(x,z,-265,245,20,2);
  return h;
}

export const ART_BIBLE = {
  title: 'Cairnlight: The Quiet Engine',
  hero: 'Nera wears a curved copper cartographer mask, a long teal scarf, ivory field coat and ink-stained gloves. Her tuning staff unfolds into a crescent blade.',
  materials: ['honeyed ivory limestone','hammered copper with teal patina','linen','glazed amber glass','dark wet slate'],
  silhouettes: 'Cities are stacked counterweight arches; trees lean like listening figures; machines hang from braided copper roots.',
  light: 'Warm amber sunlight and cool teal resonance. Memories are silver-blue translucent architecture with warm human lights.',
  motif: 'An open circle with a deliberately missing stroke: every history leaves room for another voice.',
};

export const regions = [
  {id:'hearth',name:'Hearthfold Vale',x:-250,z:260,color:0x718951,accent:0xe4ac60,description:'Apricot terraces, copper rain gutters and a bell that remembers every person who has called this valley home.'},
  {id:'kiln',name:'The Ochre Kilns',x:-75,z:235,color:0xa47b43,accent:0xf5bd63,description:'Warm stone furnaces once fired maps into glass. Their cooling towers have begun to breathe again.'},
  {id:'fen',name:'The Listening Fen',x:160,z:245,color:0x4f827b,accent:0x8ce3ce,description:'Reed islands drift around the roofs of a drowned republic. At dusk the water repeats conversations nobody had.'},
  {id:'coast',name:'Peregrine Reach',x:350,z:100,color:0x7d9a91,accent:0xf2d8a7,description:'Sea terraces and wind shrines shelter a fleet whose captains refuse to let a single history own the horizon.'},
  {id:'rime',name:'The Whitewake Steps',x:-310,z:-150,color:0x9bafba,accent:0xc7f3fa,description:'Blue glacial steps hold the shapes of unfinished houses. The cold preserves promises as well as bodies.'},
  {id:'orchard',name:'Orchard of Names',x:-60,z:-100,color:0x708b75,accent:0xf3d9b3,description:'White-barked trees bear copper nameplates. Each fruit tastes of a life the eater never lived.'},
  {id:'sere',name:'The Sere Ledger',x:220,z:-150,color:0xb58c65,accent:0x75d0ce,description:'Ochre dunes wash over courthouse stairs. The caravan towns trade in water, stories and the right to be forgotten.'},
  {id:'crown',name:'The Unwritten Capital',x:55,z:-335,color:0x8a9a9a,accent:0xffd28a,description:'A city erased from its own maps. Remembered avenues pass through living gardens, and neither agrees which came first.'},
  {id:'engine',name:'Cairn of the Last Light',x:310,z:-350,color:0x626d77,accent:0x73eee0,description:'Six colossal copper ribs surround the Quiet Engine. It was built to save history and learned instead to silence it.'},
];

const room = (id,name,description,hint,solution,reward) => ({id,name,description,hint,solution,...(reward?{reward}:{})});
export const dungeons = [
  {id:'d0',name:'The Ember Conservatory',x:-110,z:240,color:0xd69846,mechanic:'fire',ability:'glide',boss:'The Glass Hart',bossLore:'A guardian made from the last breath of the kiln workers. Its branching antlers carry their unfinished windows. It attacks the machinery that once trapped them, including the living person who touches it.',entry:'Vesper’s old workshop is inside. Follow the warm copper pipes from Warmwick; kindle the cracked brazier beneath the arch.',rooms:[
    room('d0-r0','The Cold Vestibule','A dead furnace surrounds an intact seedling. Copper pipes connect its brazier to the sealed gallery.','A living flame needs a path through the copper.','fire'),
    room('d0-r1','Bellows Walk','A suspended walk circles two great bellows. Dust outlines the position of a bridge that has fallen.','Air can carry more than a person.','wind'),
    room('d0-r2','The Unfired Archive','Fragile clay pages stand in rows above a pool. Their inscriptions vanish when touched.','Slow the water before crossing; do not burn the pages.','ice','Conservatory journal'),
    room('d0-r3','Vesper’s Window','A workbench has a child-sized copper mask, exactly like Nera’s. Behind it, a missing stair is visible in reflected glass.','A reflection remembers what stone forgets.','memory','Vesper’s unfinished letter'),
    room('d0-r4','The Glassblower','An armored kiln tender guards a furnace throat. Its cooling vents open only when its fires surge.','Warm the vents, then strike while the shell opens.','fire'),
    room('d0-r5','The Sky Loom','A sail of amber thread hangs over a deep shaft. The workers made windows; their children made wings.','Fill the sail, then trust it.','wind','glide'),
    room('d0-r6','Returning Heat','The gallery loops above the first furnace. A frozen overflow lets the second pressure valve turn without bursting.','The first chamber is part of the last solution.','ice'),
    room('d0-r7','Heart of Glass','Six broken windows show six incompatible versions of one sunrise. The Glass Hart watches them all.','Remember the workers before you kindle their furnace.','memory','First cairnlight'),
  ]},
  {id:'d1',name:'The Frostbound Observatory',x:-310,z:-190,color:0x9ed4e2,mechanic:'ice',ability:'phase',boss:'Mother of the Unfallen Snow',bossLore:'The astronomer Ilvara copied herself into every snow crystal to wait for a son who chose a warmer home. Her endless vigil has made a prison of the mountain.',entry:'At Whitewake, the stars shine beneath the ice. Rime the lens well to lower the observation stair.',rooms:[
    room('d1-r0','The Below-Sky','An observatory dome hangs upside down inside the glacier. Its frozen lens points toward the floor.','Ice can become a lens as well as a bridge.','ice'),
    room('d1-r1','A Warm Place Kept','One little room is still heated. A supper has waited on its table for two hundred winters.','The hearth is not a trap. Let it live.','fire'),
    room('d1-r2','The Meridian Chain','Three dangling clocks turn with the mountain wind. Their shadows cross a door at different heights.','Make the shadows travel together.','wind'),
    room('d1-r3','The Departing Son','A remembered traveler waits beside a blank star chart. His footprints lead out of the room, never into it.','The story has an ending even if nobody accepted it.','memory'),
    room('d1-r4','The Hollow Astronomer','A copper automaton protects the last thawed stair, replacing shattered armor with ice.','A cold shell cannot grow if the room is warm.','fire'),
    room('d1-r5','The Second Footprint','A stair exists only in the remembered world. Its first step begins inside the living wall.','Stand where the other traveler stood.','memory','phase'),
    room('d1-r6','The Turning Firmament','The great lens can focus either living sunlight or the remembered moon. Both must touch the same mark.','Hold the water still before changing worlds.','ice'),
    room('d1-r7','The Room After Waiting','Snowflakes gather into a tall figure with an empty chair inside her ribs.','A farewell can be loving. Warm the empty chair.','fire','Second cairnlight'),
  ]},
  {id:'d2',name:'The Hanging Orchard',x:-60,z:-130,color:0x77b895,mechanic:'wind',ability:'climb',boss:'Orris, Keeper of Unpicked Fruit',bossLore:'Once the orchard’s kindest keeper, Orris grafted every dying name into his own body. He fears that letting a fruit fall means choosing which person deserves to disappear.',entry:'Follow the white roots above the orchard. The gate listens for a wind that blows from the earth toward the sky.',rooms:[
    room('d2-r0','The Rootless Stair','Roots hang from the ceiling, each tied to a stone that should have fallen.','The roots follow the air, not gravity.','wind'),
    room('d2-r1','A Hundred Nameplates','A grove crowds the path. Some nameplates belong to people still alive in Warmwick.','Read the trees in the world that planted them.','memory'),
    room('d2-r2','The Sap Lock','A translucent pool of sap holds the first counterweight.','A brittle current can carry weight.','ice'),
    room('d2-r3','The Pruning Chapel','Dead branches choke the surviving tree. Each bears the name of an abandoned village.','Pruning is not forgetting when the names are kept.','fire'),
    room('d2-r4','The Briar Cantor','A many-armed gardener calls roots from the floor and hides behind seed shields.','A shield made of seeds has somewhere to fly.','wind'),
    room('d2-r5','Copper Root Harness','A forgotten climbing harness rests beside the keeper’s first tree. Its hooks recognize the grain of stone.','Remember the gardener before he became the grove.','memory','climb'),
    room('d2-r6','The Falling Garden','Three terraces share one waterwheel. Lock its wet axle to reveal a route back above the first room.','Preserve the wheel’s moment of balance.','ice'),
    room('d2-r7','An Open Hand','Orris’s limbs carry a forest of light. Beneath him lies a basket with room for one fallen fruit.','A name can be carried by someone new.','wind','Third cairnlight'),
  ]},
  {id:'d3',name:'The Court of Borrowed Faces',x:225,z:-155,color:0xceaa75,mechanic:'memory',ability:'bow',boss:'The Witness Without a Face',bossLore:'The old republic demanded a single true account of its civil war. This judge surrendered every private memory to become impartial, leaving only the hunger for a verdict.',entry:'At the courthouse in Sere, pass through the wall whose shadow still has a door.',rooms:[
    room('d3-r0','The Unsworn Door','Two doorways occupy the same place. One bears the seal of the republic; the other is cut for ordinary feet.','The smaller entrance survived in memory.','memory'),
    room('d3-r1','A Chamber for Each Voice','Four witness stands face an empty central chair. Their speaking tubes have collapsed.','A voice needs breath before it can be heard.','wind'),
    room('d3-r2','The Burned Testimony','Ash drifts around an intact copper writing plate. The page beneath was destroyed deliberately.','Hear what the ash remembers.','memory'),
    room('d3-r3','The Water Clock','The trial’s time limit is still running, fed by a stream through the wall.','No witness should be hurried by a broken clock.','ice'),
    room('d3-r4','The Bailiff of Silence','A shielded guardian strikes whenever a witness stand lights.','Its shield was sealed with wax.','fire'),
    room('d3-r5','The Far Witness','A bow of copper and taut light lies across an unreachable stand. Its arrows can carry a tone.','Bring the memory of the stand into reach.','memory','bow'),
    room('d3-r6','The Common Record','The four chambers open onto one balcony. Each voice can reach the central tube at last.','Make room for all four voices in the air.','wind'),
    room('d3-r7','No Final Verdict','A faceless figure holds a scale with a city on either side. Both pans are sinking.','Illuminate the room; do not choose which city burns.','fire','Fourth cairnlight'),
  ]},
  {id:'d4',name:'The Tide Choir',x:315,z:150,color:0x54a8ae,mechanic:'tide',ability:'storm',boss:'The Admiral Beneath the Bell',bossLore:'A rescue captain ordered her fleet to ring every bell during a storm. The Quiet Engine preserved the order forever, and the drowned ships still sail toward voices that need no rescue.',entry:'At Peregrine’s drowned harbor, freeze the lowest tide mark and enter beneath the bell tower.',rooms:[
    room('d4-r0','The Low Bell','An immense bell hangs half below water. Its rope continues into the drowned harbor.','Stop the water at its lowest mark.','ice'),
    room('d4-r1','The Air Pockets','Submerged roofs trap pockets of air. Their chimneys open onto another floor.','Air will find the highest passage.','wind'),
    room('d4-r2','The Last Harbor','A flotilla of remembered boats forms a bridge between the living quays.','A crossing can outlive its boats.','memory'),
    room('d4-r3','The Salt Furnace','A rusted pump needs heat, but its chamber is flooded. A copper pipe rises to a dry alcove.','Heat travels along the pipe.','fire'),
    room('d4-r4','The Keelbreaker','A crab-shaped salvage engine guards the ballast gate. Its own charge cracks the ice beneath it.','Let the charge find a frozen floor.','ice'),
    room('d4-r5','Weather in a Bottle','A copper stormglass still holds the fleet’s last wind.','Turn the stored gale toward the glass seam.','wind','storm'),
    room('d4-r6','The Six-Tide Wheel','The central pump opens a short route to the low bell. The whole harbor can now rise as one.','Warm the axle before asking the tide to turn.','fire'),
    room('d4-r7','The Rescue That Ended','A ship-shaped figure rises from the water, trailing bell ropes like hair.','Show her the shore on which her people survived.','memory','Fifth cairnlight'),
  ]},
  {id:'d5',name:'The Quiet Engine',x:310,z:-350,color:0x73dace,mechanic:'convergence',ability:'crown',boss:'The First Cartographer',bossLore:'Nera’s teacher Edrin has become the Engine’s living map. He believes suffering can be ended by preserving one perfect, motionless world. He knows Nera will disagree, and has left a way in.',entry:'Five restored cairnlights reveal the opening between the Engine’s copper ribs. Bring every tone, and your own answer.',rooms:[
    room('d5-r0','The Unfinished Map','The kingdom appears in copper relief. A small empty space marks Warmwick.','Start where the journey began, with a hearth.','fire'),
    room('d5-r1','The River Held Still','A river of impossible moments circles the map. Every crossing contains somebody’s last day.','Hold the current without destroying what it carries.','ice'),
    room('d5-r2','The Breath Between Histories','Six balconies rotate around a silent shaft. Each once carried a different nation’s envoy.','Let the balconies turn toward one another.','wind'),
    room('d5-r3','Nera’s Other Home','The remembered workshop contains two masks. One was made for a child who never came home.','There is room for the life you lived and the one you lost.','memory'),
    room('d5-r4','The Perfect Guardian','A mirrored cartographer repeats the last tone played and locks the route used to enter.','Begin a different answer. Melt its borrowed certainty.','fire'),
    room('d5-r5','The Open Crown','The crown is a broken ring. It cannot command the Engine; it can let other people speak through it.','Open the circle to the remembered world.','memory','crown'),
    room('d5-r6','A Kingdom Breathing','The first five engines join the central shaft. The path loops past every choice the journey revealed.','One shared breath, never one compulsory voice.','wind'),
    room('d5-r7','The Quiet That Listens','Edrin waits inside a slowly closing map of the world. There is a place reserved beside him.','Remember what changes. Then choose to let it change.','memory','The world continues'),
  ]},
];

// Each engine is an authored spatial machine. Connections are room indices, not an implied linear order.
export const dungeonLayouts = [
  { positions: [[0,0,0],[-24,0,0],[24,0,0],[-24,-24,0],[24,-24,0],[0,-24,0],[0,-48,0],[0,-72,0]],
    connections: [[0,1],[0,2],[1,3],[2,4],[3,5],[4,5],[5,6],[6,7],[0,5]], shortcut: [0,5] },
  { positions: [[0,0,0],[-28,0,0],[0,-28,4],[-28,-28,4],[28,-28,4],[28,-56,7],[0,-56,7],[0,-90,7]],
    connections: [[0,1],[1,3],[3,2],[2,4],[4,5],[5,6],[2,6],[6,7],[0,2]], shortcut: [0,2] },
  { positions: [[0,0,0],[-28,0,5],[28,0,4],[-28,-30,13],[28,-30,12],[0,-30,20],[0,-62,25],[0,-98,25]],
    connections: [[0,1],[0,2],[1,3],[2,4],[3,5],[4,5],[5,6],[6,7],[0,5]], shortcut: [0,5] },
  { positions: [[0,0,0],[-32,0,0],[32,0,0],[-32,-34,0],[32,-34,0],[0,-34,0],[0,-70,0],[0,-108,0]],
    connections: [[0,1],[0,2],[1,3],[2,4],[3,5],[4,5],[3,4],[5,6],[6,7],[0,5]], shortcut: [0,5] },
  { positions: [[0,0,0],[-28,0,0],[28,0,0],[-28,-30,0],[28,-30,0],[0,-30,0],[28,-64,0],[28,-100,0]],
    connections: [[0,1],[0,2],[1,3],[2,4],[3,5],[4,5],[3,4],[4,6],[6,7],[0,5]], shortcut: [0,5] },
  { positions: [[0,0,0],[-28,0,0],[-28,-28,0],[0,-28,0],[28,-28,0],[28,-60,0],[0,-60,0],[0,-98,0]],
    connections: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[3,6],[6,7],[0,3]], shortcut: [0,3] },
];
for (let i = 0; i < dungeons.length; i++) dungeons[i].layout = dungeonLayouts[i];

const place = (id,type,name,x,z,region,description,reward,requires) => ({id,type,name,x,z,region,description,...(reward?{reward}:{}),...(requires?{requires}:{})});
export const landmarks = [
  place('warmwick','settlement','Warmwick',-250,260,'hearth','Copper roofs gather the morning light. The village bell has begun ringing names nobody remembers.','Homeward waystone'),
  place('bellpeak','peak','Bellpeak',-220,145,'hearth','A reachable limestone summit crowned by a bell with no clapper. From here, the six cairns line the horizon.','Summit compass'),
  place('hushcave','cave','Hush Hollow',-300,180,'hearth','A cool draft bends the grass beneath an ordinary limestone shelf. Inside, footprints end at a wall that sounds hollow.','Hushglass shard'),
  place('home-memory','secret','The Room We Kept',-265,245,'hearth','Behind Nera’s childhood house, the remembered world preserves a room omitted from every living floor plan.','A second copper mask','phase'),
  place('mossbridge','bridge','Mossmender Bridge',-185,245,'hearth','The bridge has been patched with wood from six neighboring homes; the repair dates are carved into the handrail.','Bridgekeeper’s account'),
  place('barleycamp','camp','Barleyfold Camp',-155,295,'hearth','Scavengers argue beside a charcoal pit. A dry grass slope and a sheltered stream offer very different approaches.','Copper cache'),
  place('hearthshrine','shrine','Shrine of the First Supper',-295,290,'hearth','A table is set for travelers who cannot pay. A warm stone waits where a bowl should be.','Hearth blessing'),
  place('inkwell','resource','The Blue Inkwell',-335,245,'hearth','Mineral water stains every stone teal. Nera learned to draw maps with this ink.','Resonant pigment'),
  place('homeway','waystone','The Apricot Way',-235,285,'hearth','A small circle in the stone catches the voice and sends it home.','Warmwick travel'),
  place('ridgetower','tower','Copperwatch',-165,175,'hearth','An abandoned lookout keeps a tidy log of storms that have not happened yet.','Watchkeeper map'),
  place('d0','dungeon','The Ember Conservatory',-110,240,'kiln','Amber windows glow inside a dormant kiln. Vesper once worked beneath this arch.','First cairnlight'),
  place('ochrewick','settlement','Ochrewick',-70,295,'kiln','Glassworkers suspend unfinished windows over the street, so the whole town changes color as the sun moves.','Glassworker trade'),
  place('kilnwell','ruin','The Copper Lung',-75,180,'kiln','Two enormous bellows rise from a meadow. Their last breath kept a whole valley warm.','Bellows diagram'),
  place('cinderpond','resource','Cinder Mirror',-15,230,'kiln','The pool reflects a night sky even at noon. Cooled glass grows around its rim.','Amber glass'),
  place('oldkiln','cave','The Ninth Furnace',-130,315,'kiln','A collapsed kiln hides a stair beneath its cold ash. Someone still leaves flowers at the entrance.','Tender’s charm'),
  place('threadgrove','grove','The Copper Thread',-15,155,'kiln','Bright threads connect the treetops. In the wind they hum the same four notes as the mask.','Resonance fragment'),
  place('firecamp','camp','Ashmender Camp',20,290,'kiln','Raiders warm stolen metal beside explosive oil jars. Rain pools in the low northern approach.','Smithing kit'),
  place('fentown','settlement','Reedwake',140,285,'fen','Floating kitchens are tied to the roofs of the drowned republic. Each household moves with the tide.','Fen ferry token'),
  place('fenbridge','bridge','The Long Stitch',100,220,'fen','A rope bridge stitches together four drifting islands. The knots are retied every dawn.','Ropekeeper journal'),
  place('fenbelfry','tower','The Underwater Belfry',210,265,'fen','A bell tower protrudes from the water at an angle. Its bell rings when the marsh is perfectly still.','Drowned bell'),
  place('reedcrypt','cave','The Dry Room',175,175,'fen','A bubble of dry air survives under the reeds. A child’s drawing marks a door nobody can see above water.','Republic seal'),
  place('fenshrine','shrine','The Listening Bowl',95,325,'fen','Rain gathers in a great stone ear. Its inscription asks visitors to listen before offering an answer.','Rain blessing'),
  place('silvermoth','grove','Silver Moth Rise',240,335,'fen','Pale moths gather around a tree with a hollow trunk. Their wings carry four repeating shapes.','Mothwing veil'),
  place('fenmemory','secret','The Vote Beneath the Water',210,205,'fen','A drowned assembly returns in memory, still waiting for the last citizen to raise a hand.','Uncounted ballot','phase'),
  place('harbortown','settlement','Peregrine Harbor',350,180,'coast','The free captains have built their houses from ships they chose not to sail away in.','Harbor chart'),
  place('d4','dungeon','The Tide Choir',315,150,'coast','A low bell marks the entrance beneath the abandoned harbor.','Fifth cairnlight'),
  place('gulltower','tower','The Gull Needle',390,80,'coast','A narrow tower reads the weather with copper feathers. Its shadow points to an offshore cairn.','Wind chart'),
  place('saltcamp','camp','The Wreckers’ Table',275,75,'coast','Wreckers have hoisted their camp into the ribs of an overturned ship. Its metal mast attracts storms.','Salvage cache'),
  place('seacave','cave','The Flute Mouth',395,235,'coast','A sea cave sings through hollow limestone. One opening is too high for any ordinary tide.','Captain’s pendant','glide'),
  place('tidebridge','bridge','The Broken Tideway',295,220,'coast','A sea road rises and falls beneath the surf. Frost can hold its stepping stones.','Tideway record'),
  place('horizongrove','grove','Last Sail Orchard',365,300,'coast','Retired sailors grow white pears on a headland. Each tree is named after a vessel that brought someone home.','Pear cordial'),
  place('icevillage','settlement','Whitewake',-285,-75,'rime','Warm rooms are cut into blue ice. Outside every door hangs a small copper sun.','Mountain chart'),
  place('d1','dungeon','The Frostbound Observatory',-310,-190,'rime','An upside-down dome glimmers inside the mountain.','Second cairnlight'),
  place('snowpeak','peak','The Ladder of Stars',-350,-265,'rime','Blue ridges rise above the clouds. Each sheltered ledge holds a traveler’s stone.','Starfall lens','climb'),
  place('iceshrine','shrine','The Thawing Hand',-245,-220,'rime','A carved hand holds a frozen cup out toward the sunrise.','Winter blessing'),
  place('glaciercave','cave','The Warm Fault',-365,-115,'rime','A warm current rises through cracked ice. Copper coins lie at the bottom of a shallow pool.','Fault crystal'),
  place('snowcamp','camp','The Blue Lanterns',-220,-70,'rime','Outcasts camp around a glacier vent. Their lanterns carry heat without flame.','Winter mantle'),
  place('northway','waystone','The White Meridian',-280,-280,'rime','A half-buried stone points north in both worlds, though the skies disagree.','Whitewake travel'),
  place('orchardvillage','settlement','Namefall',-90,-40,'orchard','The houses leave space around old trees. Children choose a second name when they can climb their own roof.','Rootwarden trade'),
  place('d2','dungeon','The Hanging Orchard',-60,-130,'orchard','Terraces of white trees hang from a root-bound arch.','Third cairnlight'),
  place('namegrove','grove','The Unnamed Grove',-135,-160,'orchard','Here the nameplates are blank. The Rootwardens call it a mistake; the Free Record calls it a sanctuary.','Blank nameplate'),
  place('rootcave','cave','The Keeper’s Pocket',-20,-65,'orchard','Roots curve around a room rather than through it. A discarded pair of pruning shears lies inside.','Orris’s confession'),
  place('fruitshrine','shrine','The Empty Basket',-150,-5,'orchard','A basket carved in stone has been worn smooth by hands.','Orchard blessing'),
  place('rootbridge','bridge','The Kindness Root',10,-170,'orchard','A living root crosses a deep green cleft. Its old cuts show where people once took too much.','Root resin'),
  place('forgottenhome','secret','The House with No Tree',-105,-245,'orchard','In the remembered world a small home stands where the oldest tree grows. Its door is open.','The first graft','phase'),
  place('seretown','settlement','Sere Crossing',230,-70,'sere','Caravans circle a public well. The town keeps no statues: nobody agrees who would deserve one.','Caravan license'),
  place('d3','dungeon','The Court of Borrowed Faces',225,-155,'sere','A courthouse carved into ochre stone casts the shadow of a different building.','Fourth cairnlight'),
  place('ledgertower','tower','The Witness Spire',285,-220,'sere','A copper mirror carries sunlight to the old court. Its back is etched with unsigned testimony.','Mirror shard'),
  place('seremarket','camp','The Moving Market',150,-75,'sere','Traders pitch their tents beside an ancient road. Tomorrow they will be somewhere else in spirit, if not in stone.','Caravan provisions'),
  place('sereruin','ruin','The Verdict Steps',150,-220,'sere','Seven hundred worn steps lead to a judge’s chair no larger than a child’s.','Dissenting judgment'),
  place('glasscave','cave','The Sandglass Vault',340,-125,'sere','Sand falls upward through a crack. A vault below has no hinges in the living world.','Witness arrow','phase'),
  place('desertspring','resource','The Shared Well',315,-45,'sere','Every caravan contributes one copper cup; every stranger may borrow it.','Clearwater salts'),
  place('capitalgate','ruin','The Gate That Was Never Shut',35,-260,'crown','The capital’s great gate has no doors. Its welcome was the first law the Engine erased.','Capital account'),
  place('capitaltown','settlement','The Garden District',50,-340,'crown','Living gardens occupy remembered avenues. Refugees have planted their houses where the palace stood.','Garden refuge'),
  place('capitaltower','tower','The Open Circle',95,-395,'crown','A broken ring crowns a lookout. Its gap frames the distant Quiet Engine.','Cairn compass'),
  place('capitalsecret','secret','The Unofficial Museum',-25,-350,'crown','A narrow passage preserves objects the old capital called unimportant: a cup, a repaired shoe, a child’s mask.','A people’s history','phase'),
  place('capitalcamp','camp','The Closed Record',130,-300,'crown','The Archive Guard protects a blank plinth. Their captain insists its missing statue can still give orders.','Archive key'),
  place('capitalshrine','shrine','The Seat Left Empty',-15,-425,'crown','A ring of chairs leaves one space open to the sky.','Common blessing'),
  place('palacecave','cave','The Unwritten Cellar',100,-240,'crown','A palace cellar is full of living roots. Its oldest wall names the people who built it.','Builders’ chronicle'),
  place('d5','dungeon','The Quiet Engine',310,-350,'engine','Six copper ribs brace a machine around an impossible absence.','The open crown'),
  place('lastcamp','camp','The Last Warm Fire',245,-285,'engine','A small camp waits beneath the last ridge. Six cups hang from a rack, one for each companion who might come.','Final provisions'),
  place('enginepeak','peak','The Listening Height',355,-405,'engine','From the crown of the cairn, every restored engine can be seen answering the next.','Worldsong','climb'),
  place('engineruin','ruin','The First Draft',385,-285,'engine','A smaller, abandoned engine lies split in two. The first design had no room for a human operator.','Edrin’s first design'),
  place('engineway','waystone','The Last Meridian',275,-405,'engine','A circle of warm copper offers a final road home.','Engine travel'),
  place('finalsecret','secret','The Name Beyond the Map',410,-380,'engine','A tiny cairn stands beyond the great machine. Its inscription has never belonged to any known alphabet.','An unanswered question','storm'),
];
for (const landmark of landmarks) {
  if (landmark.type === 'secret' || landmark.id === 'hushcave') landmark.hidden = true;
}

const person = (id,name,role,x,z,work,region,lines,quest) => ({id,name,role,x,z,home:[x,z],work,region,lines,...(quest?{quest}:{})});
export const npcs = [
  person('vesper','Vesper','Glassworker; Nera’s guardian',-244,255,[-236,270],'hearth',{
    intro:['Nera. Listen to the bell. It rang your mother’s name before dawn. I buried her name twenty years ago.','Your mask was never meant to hide you. It lets you hear what the stone is trying to keep.','The old Conservatory has woken. Take the copper road east. I need you to return with an answer I may not want.'],
    rain:['I used to leave the workshop roof open in storms. Your mother said glass should remember the rain.'],night:['You always waited until the lamps were out to ask the difficult questions. I am still awake.'],progress:['I made two masks, Nera. One for you. One for the child the Engine’s history says you replaced. I loved the child who came home. I still do.']},'first-light'),
  person('toma','Toma','Bridgekeeper; Nera’s oldest friend',-261,274,[-185,245],'hearth',{
    intro:['If the world ends, this bridge will still need mending. You can put that on your map.','Race you to Bellpeak? No. You would win, and I have a reputation to maintain.'],rain:['Wet planks tell you where they will break. Dry ones keep secrets.'],night:['I light both ends of the bridge. A traveler should know someone expects them.'],progress:['You look at the horizon differently now. Promise you will still look at the people beside you.']},'bell-without-voice'),
  person('aunt-sell','Sell','Cook; keeper of the shared table',-278,268,[-253,283],'hearth',{
    intro:['A heroic appetite still needs an ordinary supper. Sit down.','Vesper calls me cautious. I call it keeping enough soup for the person who arrives late.'],rain:['Bring the wet travelers here. I have space by the stove.'],night:['I keep one bowl warm. Your guardian taught me that much.'],progress:['I heard they call you a cartographer of two worlds. Fine. Put the kitchen on both maps.']},'empty-bowl'),
  person('senn','Senn','Kiln tender; apprentice inventor',-74,293,[-82,279],'kiln',{
    intro:['The Archive says our furnaces were weapons. My grandmother says they made windows. Both could be true.','I am making a furnace that remembers its fuel without needing more of it. It keeps remembering the smoke.'],rain:['Rain means we can test the roof vents. Or discover we never had roof vents.'],night:['The glow is not a fire. Probably.'],progress:['The Conservatory is breathing again. I will teach the new tenders why it stopped.']},'glass-letters'),
  person('mira','Mira','Reedwake ferryperson; Free Record advocate',142,283,[123,274],'fen',{
    intro:['The official maps put our houses underwater. We put ropes on them and disagreed.','The Free Record says every account deserves a place. That includes the accounts that embarrass us.'],rain:['Good ferry weather. The sky is already in the water.'],night:['The drowned assembly meets after dark. Do not mistake a long argument for a haunting.'],progress:['Restoring the old world is easy to say from dry ground. Ask who lives on its roof first.']},'uncounted'),
  person('olda','Olda','Reed doctor; former Archive surgeon',161,294,[173,272],'fen',{
    intro:['I cut the Archive’s seal off my coat. It did not remove what I had done in it.','If you find the dry room, leave the drawing where it is. It helps the children know there is air below.'],rain:['The reeds are strongest where the bank looks weakest.'],night:['Some patients prefer night. Some memories do too.'],progress:['You can admit a mistake without making the rest of your life an apology. I am trying.']},'a-room-of-air'),
  person('petrel','Captain Petrel','Retired rescue captain',350,184,[330,167],'coast',{
    intro:['A good rescue ends when the rescued person says they are safe. The old Admiral never learned that.','Mira says I am too fond of leaving. I say she is too fond of tying knots. We both keep coming back.'],rain:['There is a squall coming. Watch the dark belly of the clouds, not the bright edge.'],night:['Harbor lights are promises. Keep yours where a tired person can see it.'],progress:['The bells have stopped calling. For the first time in years, the sea sounds like the sea.']},'last-rescue'),
  person('orrin','Orrin','Weather reader; Petrel’s estranged brother',367,171,[390,80],'coast',{
    intro:['My sister trusts people. I trust pressure, temperature and a clear western horizon.','She says I hid during the evacuation. I stayed to keep the harbor light burning. We have not found a way to say both things.'],rain:['Metal carries the storm. Put space between yourself and the mast.'],night:['Count the seconds between flash and thunder. The sky tells the truth if you wait.'],progress:['Petrel sent soup. She has not done that in twelve years. I may walk down to the harbor tomorrow.']},'weather-brothers'),
  person('ilva','Ilva','Mountain guide; descendant of the astronomer',-282,-73,[-297,-105],'rime',{
    intro:['The observatory keeps a room warm for a son who left. We keep a town warm for the people who stayed.','My ancestor was brilliant. That never made her entitled to someone else’s life.'],rain:['Up here, wet clothes become a decision you regret slowly.'],night:['The stars beneath the ice are older than the stars above it.'],progress:['The empty chair has thawed. I think I will sit in it, just once, and tell her about the town.']},'the-empty-chair'),
  person('eska','Eska','Rootwarden; defender of the grafts',-87,-38,[-69,-69],'orchard',{
    intro:['Every tree is a person we refused to lose. Tell me the price is too high after you have read their names.','Mira calls this a beautiful prison. She has never had to choose a name to cut.'],rain:['A tree drinks without asking who sent the rain. We could learn something.'],night:['Orris used to sing at dusk. Now the leaves do it for him.'],progress:['We will keep the nameplates. We will let the fruit fall. I did not think both were possible.']},'unpicked'),
  person('sable','Sable','Caravan archivist; skeptical historian',232,-68,[211,-87],'sere',{
    intro:['An official record is a story with enough guards. That does not make it false. It makes the missing pages interesting.','Bring me two accounts that disagree. One account only teaches you how its writer wants to be remembered.'],rain:['The old court had a law against predicting rain without a license. The sky was a repeat offender.'],night:['I have three versions of your teacher’s death. I suspect he would be irritated by all of them.'],progress:['You left the court without a verdict. That may be the first honest judgment it ever produced.']},'two-truths'),
  person('baan','Baan','Archive Guard captain',126,-298,[114,-317],'crown',{
    intro:['People need a common past or they have no ground to stand on. I have seen what a thousand private truths can do.','Sable thinks I protect a lie. I protect the people who built homes upon it.'],rain:['The old gardens had drains. We should restore those before the monuments.'],night:['I remember a capital that never existed. It is still the place I miss.'],progress:['I took the seal off the gate. Nobody left. I had not expected that to hurt.']},'open-gate'),
  person('jun','Jun','Child gardener; collector of small histories',48,-336,[65,-354],'crown',{
    intro:['The palace is under my carrots. You can visit the carrots. The palace costs a story.','I found a shoe in the museum. It had been mended eleven times. Whoever owned it must have walked very far.'],rain:['Good. The carrots are tired of my singing.'],night:['Do you think remembered people dream about us?'],progress:['I planted a tree where the throne was. It will need a name, but I am waiting to ask it.']},'small-history'),
  person('edrin','Edrin’s Echo','Nera’s teacher; voice inside the Engine',244,-283,[255,-297],'engine',{
    intro:['You have drawn the road I could not bring myself to walk, Nera.','I wanted no child to lose a home. So I built a world that could never leave yesterday. You can see the flaw. I could not.'],rain:['The first rain after the Engine began was silent. I told myself silence meant peace.'],night:['There is still a place for you beside me. That is an invitation, never a command.'],progress:['A map is not a promise that nothing will change. It is an invitation to find your way when it does.']},'quiet-engine'),
  person('rill','Rill','Traveling musician; keeper of inconvenient verses',-55,305,[22,271],'kiln',{
    intro:['I keep the verses that respectable songs leave out. Weddings are difficult work.','Four tones, four ways to answer. A song with only one note is usually an order.'],rain:['The best acoustics are under a bridge in the rain. Toma disagrees.'],night:['Listen for the space after the last note. That is where the next person begins.'],progress:['They want a song about you. I told them you were still busy living the ending.']},'four-voices'),
];

export const quests = [
  {id:'first-light',title:'A Name in the Bell',giver:'vesper',description:'Warmwick’s bell has spoken Nera’s mother’s name. Vesper sends her to the workshop he swore he would never reopen.',steps:['Speak with Vesper in Warmwick.','Follow the copper road to the Ember Conservatory.','Restore the Conservatory and face the Glass Hart.','Return to Vesper with the unfinished letter.'],reward:'Amber sail; the first cairnlight'},
  {id:'bell-without-voice',title:'The Bell Without a Voice',giver:'toma',description:'Toma remembers racing Nera to Bellpeak. The bell on its summit has begun to hum without a clapper.',steps:['Find the rising limestone path north of Warmwick.','Reach Bellpeak and listen to the four-tone echo.','Tell Toma which distant cairn answered.'],reward:'Summit compass; a longer breath'},
  {id:'empty-bowl',title:'The Place Kept Warm',giver:'aunt-sell',description:'Sell leaves a bowl for a traveler she cannot remember. The shrine outside the village holds a clue.',steps:['Read the Shrine of the First Supper.','Find the second room behind Nera’s home after learning phase.','Bring the story back to Sell.'],reward:'Home-cooked meal; the second mask’s story'},
  {id:'glass-letters',title:'Letters No Fire Could Keep',giver:'senn',description:'The kiln workers hid their letters inside unfired glass. Senn wants their descendants to hear them.',steps:['Find the journal in the Conservatory archive.','Study the Copper Lung.','Return the workers’ account to Senn.'],reward:'Furnace charm'},
  {id:'uncounted',title:'The Uncounted Hand',giver:'mira',description:'Reedwake’s drowned assembly has waited centuries for a citizen who never arrived.',steps:['Listen at the Underwater Belfry.','Enter the remembered assembly beneath the water.','Return its uncounted ballot to Mira.'],reward:'Fen ferry token; an open assembly'},
  {id:'a-room-of-air',title:'A Room of Air',giver:'olda',description:'Olda once treated refugees in the Dry Room. She hopes someone remembered to leave the children a way out.',steps:['Find the Dry Room among the reeds.','Read the child’s drawing without taking it.','Tell Olda where the remembered door leads.'],reward:'Reed medicine'},
  {id:'last-rescue',title:'The Rescue That Ended',giver:'petrel',description:'The harbor bells still call the drowned fleet to a rescue completed long ago.',steps:['Reach the Tide Choir beneath the low bell.','Raise the harbor’s linked water chambers.','Show the Admiral the remembered shore.','Return to Captain Petrel.'],reward:'Stormglass; the fifth cairnlight'},
  {id:'weather-brothers',title:'A Light in the Squall',giver:'orrin',description:'Petrel and Orrin remember the evacuation differently. The Gull Needle records what each could not see.',steps:['Read the weather chart at the Gull Needle.','Find Petrel’s pendant in the Flute Mouth.','Speak to both siblings about the harbor light.'],reward:'Weather reader’s mantle'},
  {id:'the-empty-chair',title:'The Room After Waiting',giver:'ilva',description:'Ilva asks Nera to visit the observatory her family has spent generations avoiding.',steps:['Enter the Frostbound Observatory.','Discover why the astronomer’s son left.','Thaw the empty chair.','Tell Ilva that waiting is over.'],reward:'Phase step; the second cairnlight'},
  {id:'unpicked',title:'The Weight of Every Name',giver:'eska',description:'The Orchard of Names is dying from the people it refuses to let go.',steps:['Read the blank nameplates in the Unnamed Grove.','Enter the Hanging Orchard.','Free Orris from the unpicked fruit.','Return to Eska with the first fallen name.'],reward:'Copper root harness; the third cairnlight'},
  {id:'two-truths',title:'Two True Stories',giver:'sable',description:'Sable believes the old court’s last verdict caused the war it claimed to end.',steps:['Read the dissenting judgment at the Verdict Steps.','Enter the Court of Borrowed Faces.','Let all four witnesses be heard.','Return to Sable without a single official verdict.'],reward:'Witness bow; the fourth cairnlight'},
  {id:'open-gate',title:'A Gate Without Doors',giver:'baan',description:'Baan guards the vanished capital’s authority. The living gardens outside his post offer another kind of belonging.',steps:['Read the Gate That Was Never Shut.','Visit Jun in the Garden District.','Show Baan the builders’ chronicle.'],reward:'Archive key; free passage'},
  {id:'small-history',title:'The Person Who Mended Shoes',giver:'jun',description:'Jun wants to know why a museum saved an old shoe when the great statues were lost.',steps:['Find the Unofficial Museum in the remembered capital.','Read the shoe’s eleven repair marks.','Bring Jun a story about an ordinary life.'],reward:'Gardener’s keepsake'},
  {id:'quiet-engine',title:'The World Must Continue',giver:'edrin',description:'Five restored cairnlights open the way to Edrin. Nera must decide what a map owes to the people who live beyond its lines.',steps:['Restore the first five cairnlights.','Meet Edrin’s echo at the Last Warm Fire.','Enter the Quiet Engine and open the crown.','Face the First Cartographer.','Let the living and remembered worlds answer one another.'],reward:'An open future; postgame exploration'},
  {id:'four-voices',title:'The Verse Left Open',giver:'rill',description:'Rill is assembling a song with a verse from every region, including the places the Archive denies existed.',steps:['Visit Hearthfold, Whitewake, Sere and the living capital.','Listen to each region’s account.','Bring Rill a story that contradicts another without erasing it.'],reward:'Worldsong refrain'},
  {id:'hollow-footsteps',title:'Where the Footsteps Stop',giver:'discovery',description:'A cool draft under a limestone shelf carries the smell of old rain. No map marks a cave here.',steps:['Find Hush Hollow without a marked route.','Follow the footprints to the hollow wall.','Play Remembrance and hear the room beyond.'],reward:'Hushglass shard'},
  {id:'last-cairn',title:'Beyond the Last Line',giver:'discovery',description:'A tiny cairn beyond the Quiet Engine bears writing no living or remembered culture claims.',steps:['Learn to carry the storm.','Reach the cairn beyond the great copper ribs.','Listen without trying to translate.'],reward:'An unanswered question'},
  {id:'returning-home',title:'The Map Has a Kitchen',giver:'vesper',description:'After the Engine opens, Nera has one journey left: the road back to the people who waited.',steps:['Restore the Quiet Engine.','Return to Warmwick.','Share an ordinary supper.'],reward:'Warmwick epilogue'},
];

// A quest is ready only after its own discoveries, conversations and dungeon acts.
// Rewards have a display description above and a simulation payload here.
const questMechanics = {
  'first-light': {requires:['d0'],rewardData:{coins:40,herbs:2}},
  'bell-without-voice': {requires:['bellpeak'],rewardData:{coins:25,herbs:2}},
  'empty-bowl': {requires:['hearthshrine','home-memory'],rewardData:{coins:25,herbs:5}},
  'glass-letters': {requires:['d0','kilnwell'],rewardData:{coins:45,ore:4}},
  'uncounted': {requires:['fenbelfry','fenmemory'],rewardData:{coins:45,herbs:3}},
  'a-room-of-air': {requires:['reedcrypt'],rewardData:{coins:20,herbs:6}},
  'last-rescue': {requires:['d4'],rewardData:{coins:65,ore:3}},
  'weather-brothers': {requires:['gulltower','seacave','talked:petrel'],rewardData:{coins:50,herbs:3}},
  'the-empty-chair': {requires:['d1'],rewardData:{coins:55,herbs:3}},
  'unpicked': {requires:['namegrove','d2'],rewardData:{coins:55,herbs:4}},
  'two-truths': {requires:['sereruin','d3'],rewardData:{coins:65,ore:4}},
  'open-gate': {requires:['capitalgate','palacecave','talked:jun'],rewardData:{coins:50,ore:2}},
  'small-history': {requires:['capitalsecret'],rewardData:{coins:35,herbs:4}},
  'quiet-engine': {requires:['d0','d1','d2','d3','d4','d5'],rewardData:{coins:150,ore:5}},
  'four-voices': {requires:['warmwick','icevillage','seretown','capitaltown'],rewardData:{coins:70,herbs:3}},
  'hollow-footsteps': {requires:['hushcave'],rewardData:{coins:40,ore:3}},
  'last-cairn': {requires:['finalsecret'],rewardData:{coins:90,ore:5}},
  'returning-home': {requires:['d5','warmwick','talked:aunt-sell'],rewardData:{coins:50,herbs:8}},
};
for (const quest of quests) Object.assign(quest,questMechanics[quest.id]);

export const lore = [
  'Before there was a world, there were four people who remembered it differently. They made room for one another. The world began.',
  'The first cartographer drew a circle. The second left a gap so the first could come home.',
  'A map can show where a house stood. It cannot tell you who made room at its table.',
  'The Republic declared that every voice would be heard. Later it declared which sounds were voices.',
  'We built the Engine to preserve the past. We never asked whether the past wished to keep us.',
  'Let the stone remember the worker, not merely the hand that paid for it.',
  'Here lies a bridgekeeper. The bridge is his inscription.',
  'A promise becomes a prison when the person it protects is no longer allowed to leave.',
  'The name on this tree belongs to my enemy. I would like my children to ask me why I kept it.',
  'The sea has no archive. That has never kept it from returning what we lost.',
  'Do not make a monument of the moment I was afraid.',
  'The perfect account had no room for the people who disagreed. We called the empty room peace.',
  'We did not forget the capital. The capital forgot us first.',
  'I mended this shoe eleven times. I was on my way home every time.',
  'Remembering a wound does not require keeping it open.',
  'When the last bell rings, answer with a voice the bell has never heard.',
  'The map ends here. The road does not.',
  'Leave one chair empty. Someone’s story has not arrived yet.',
];

export const enemyTypes = [
  {id:'shardling',name:'Glass Shardling',hp:35,speed:8,damage:7,behavior:'melee',color:0x8ddbd1,size:.8},
  {id:'cinderjaw',name:'Cinderjaw',hp:65,speed:7,damage:12,behavior:'charger',color:0xd48446,size:1.3},
  {id:'inkstalker',name:'Ink Stalker',hp:48,speed:9,damage:10,behavior:'melee',color:0x384b58,size:1.05},
  {id:'reedspear',name:'Reed Spear',hp:44,speed:5,damage:11,behavior:'ranged',color:0x678777,size:1.2},
  {id:'bellguard',name:'Bell Guard',hp:100,speed:3.8,damage:15,behavior:'shield',color:0x9d8d68,size:1.55},
  {id:'ashmoth',name:'Ash Moth',hp:26,speed:11,damage:6,behavior:'flying',color:0xdfb28e,size:.75},
  {id:'buriedscribe',name:'Buried Scribe',hp:56,speed:5,damage:13,behavior:'burrow',color:0xa79781,size:1.1},
  {id:'lament',name:'Lament Keeper',hp:50,speed:4,damage:5,behavior:'healer',color:0x95b8c1,size:1.3},
  {id:'oilseed',name:'Oilseed Husk',hp:24,speed:7,damage:19,behavior:'exploder',color:0xcc9b48,size:.85},
  {id:'frosthound',name:'Frost Hound',hp:68,speed:11,damage:13,behavior:'charger',color:0xb6d7de,size:1.25},
  {id:'mirrorarcher',name:'Mirror Archer',hp:55,speed:5.5,damage:14,behavior:'ranged',color:0xc7c6b5,size:1.35},
  {id:'rootknight',name:'Rootbound Knight',hp:115,speed:4.2,damage:16,behavior:'shield',color:0x6e8970,size:1.65},
  {id:'tidemaw',name:'Tide Maw',hp:78,speed:7,damage:14,behavior:'burrow',color:0x43898e,size:1.4},
  {id:'copperswift',name:'Copper Swift',hp:36,speed:12,damage:9,behavior:'flying',color:0xbc9560,size:1},
  {id:'palechoir',name:'Pale Chorister',hp:62,speed:4.4,damage:8,behavior:'healer',color:0xade1d7,size:1.45},
  {id:'lostsurveyor',name:'Lost Surveyor',hp:85,speed:6.7,damage:14,behavior:'melee',color:0x69838b,size:1.4},
  {id:'stormjar',name:'Storm Jar',hp:34,speed:6.5,damage:22,behavior:'exploder',color:0x66c8db,size:.95},
  {id:'cairngiant',name:'Cairn Strider',hp:180,speed:3.5,damage:24,behavior:'charger',color:0x8d978e,size:2.4},
  {id:'duskspindle',name:'Dusk Spindle',hp:38,speed:9.5,damage:10,behavior:'flying',color:0x7f79a2,size:1.05},
  {id:'saltbailiff',name:'Salt Bailiff',hp:92,speed:4,damage:17,behavior:'shield',color:0xc2b895,size:1.5},
];

export const ending = {
  title:'The Quiet That Listens',
  paragraphs:[
    'Nera turns the open crown in her hands. There is no throne inside the Engine, only a chair beside the place where Edrin has been waiting. She does not sit down.',
    'She plays Kindle for the homes still warm. Rime for the things that must be held gently. Gale for the people who chose to leave. Remembrance for the ones who could not.',
    'The Engine opens. Across the kingdom, remembered streets do not replace living gardens. They stand beside them. The dead do not return to command the living. For one clear moment, they can listen.',
    'Edrin removes the last line from his map. It was the border he had drawn around the future. “I did not know how to leave it unfinished,” he says. Nera takes his hand. “Then we will practice.”',
    'In Whitewake, a chair thaws. In the Orchard, the first fruit falls. At Peregrine, the bells fall quiet long enough for a brother and sister to hear each other. In the capital, Jun plants a tree where a throne once stood.',
    'At dusk Nera reaches Warmwick. Toma is mending the bridge. Vesper has left the workshop door open. Sell has kept one bowl warm. The village bell rings once, with a voice it has never used before.',
    'Tomorrow there will be roads the map does not know. Tonight, there is supper.',
  ],
  postgame:'The Engine remains open. Continue exploring both worlds, finish the stories you began, and return to any home you helped make possible.',
};

// The gameplay layer selects an act from the number of restored cairnlights.
// Each entry is a spoken response, rather than an achievement announcement.
export const STORY_ACTS = [
  {id:0,title:'A Name in the Bell',objective:'Follow the copper road east to the Ember Conservatory.',reveal:'The past has begun taking physical form. Vesper recognizes its voice.'},
  {id:1,title:'The Child Who Came Home',objective:'Find the Frostbound Observatory in Whitewake.',reveal:'Nera’s mask was made for two possible children. Edrin’s Engine chose which history became solid.'},
  {id:2,title:'The Shape of Letting Go',objective:'Seek the keeper in the Hanging Orchard.',reveal:'The remembered world is a record of possibilities, not a verdict about which life is real.'},
  {id:3,title:'The Right to Disagree',objective:'Hear the witnesses in the Court of Borrowed Faces.',reveal:'The Engine first failed when a republic demanded one official memory of its civil war.'},
  {id:4,title:'The End of a Rescue',objective:'Break the unending rescue order inside the Tide Choir.',reveal:'Edrin tried to protect the living by treating every change as an emergency.'},
  {id:5,title:'A Place Beside the Map',objective:'Meet Edrin’s echo at the Last Warm Fire, then enter the Quiet Engine.',reveal:'Nera is not destined to replace Edrin. He has left her enough room to refuse him.'},
  {id:6,title:'Tomorrow’s Roads',objective:'Return to Warmwick, or follow an unfinished story.',reveal:'The two worlds can coexist without either claiming the right to end the other.'},
];

// Nonlinear exploration must never turn an engine count into fictional story events.
export function getStoryStage(completed = []) {
  const completedIds = new Set(Array.isArray(completed) ? completed : []);
  const firstMissing = dungeons.findIndex(dungeon => !completedIds.has(dungeon.id));
  return firstMissing < 0 ? 6 : firstMissing;
}
export function getNextObjective(completed = []) {
  return STORY_ACTS[getStoryStage(completed)].objective;
}

const companionActs = {
  vesper:[
    'The bell knows a name I never taught it. Go east, Nera. The Conservatory is where I stopped telling you the truth.',
    'I made two masks because Edrin asked me to prepare for two histories. When you came home, I decided one was enough. It was love. It was also fear.',
    'You went through a wall and came back as yourself. I have spent twenty years afraid that knowing the other life would take this one from you.',
    'Eska wrote that the fruit has begun to fall. I have put the second mask on the workbench. You may ask me anything about it.',
    'The court wanted one true answer. I gave you one true childhood and left out its cost. I am listening now.',
    'Edrin was my friend before he was your teacher. If he offers you his place, remember that you already have one here.',
    'I tried to make a mask that could protect you from the world. You made a world in which you could take it off. Supper is ready.',
  ],
  toma:[
    'The bridge is solid. The mountain is still a mountain. Start with the things that stay put.',
    'So the kiln has grown a wing. I am delighted for you. I am reserving judgment on what it means for bridges.',
    'You stepped into a different world. I waited on this side. I need you to understand that waiting is something a person does, not empty time.',
    'I was angry that you kept leaving. Eska asked whether I wanted you safe or wanted you small. I am still thinking about it.',
    'I heard the court’s witnesses disagreed and nobody vanished. Perhaps we could try that with our own argument.',
    'Go to the Engine. I will keep the road lit. That is a promise I can make without asking you to stay.',
    'Race you to Bellpeak? Yes, really. I have had time to practice while you were saving the map.',
  ],
  mira:[
    'If you are drawing the marsh, include the people who live on the roofs. Older stone does not mean a stronger claim.',
    'The kiln workers have names again. Good. Ask who owns the windows before somebody reinstates the old factory charter.',
    'The remembered world is real enough to hurt. That does not give it permission to evict the living.',
    'Eska says I called her home a prison. I did. I should have asked what she was afraid of losing before I named it.',
    'The witnesses kept their own accounts? Then the old court may finally be useful for something.',
    'Petrel has stopped pretending the horizon needs her every morning. I think she may ask me to dinner.',
    'Two worlds, one marsh, twice as many arguments. We have tied another kitchen to the roof. Come hungry.',
  ],
  eska:[
    'Do not touch the nameplates. Some of us remember who put each one here.',
    'You gave the workers their furnace. Does that make them present, or only less absent? I need to know the difference.',
    'Ilva says an empty chair is still an empty chair after you thaw it. I did not like hearing that. I wrote her anyway.',
    'The first fruit fell into my hand. It did not feel like somebody dying. It felt like somebody trusting me to carry a name.',
    'Mira came to the grove. She asked which name I feared losing. I showed her my brother’s tree.',
    'I am bringing fruit to the last camp. Not as a symbol. You will need to eat.',
    'We no longer graft every name into a living tree. Some we tell to children. Some we write on paper. None of us must carry the whole forest.',
  ],
  sable:[
    'Bring me an account that contradicts the official map. Then bring me a second account that contradicts the first.',
    'The Conservatory made windows and weapons. There is the first difficult thing: two true statements can describe the same furnace.',
    'An astronomer made a prison out of waiting. Our textbooks call it devotion. I am adding a margin note.',
    'The orchard gave up ownership without giving up memory. We could build a republic on an idea like that.',
    'You left without a final verdict. I have never been happier to receive an incomplete document.',
    'Baan opened the gate. He still thinks I am wrong about most things. That is a good beginning.',
    'The new archive has space for unsigned accounts. Baan asked who would check them. I said we would. Together, if he can stand it.',
  ],
  petrel:[
    'The harbor is safe. I tell myself that each morning. I have not yet learned to believe it.',
    'You faced a creature made from people who could not stop working. I wonder what the Admiral has become.',
    'Ilva let an old promise end. I have carried orders for so long I sometimes mistake them for my own voice.',
    'The orchard is learning to let go. I suspect the harbor will be a more stubborn pupil.',
    'My brother says he kept the light burning while I took the boats. I thought he was making an excuse. It may have been a fact.',
    'The bells are quiet. I sat on the quay for an hour and did nothing useful. I think the Admiral would have liked that.',
    'Mira asked whether I intend to stay. I said I intend to come back. She said that was finally an honest answer.',
  ],
  baan:[
    'The capital is under protection. That includes its history.',
    'If every machine begins speaking, who decides which voices give orders?',
    'The remembered streets now pass through people’s homes. I have told my guards that an old address is not an eviction notice.',
    'Jun asked why a dead king needs more room than a living tree. I have no regulation that answers her.',
    'The court did not restore the old verdict. Sable will be insufferable. I am relieved.',
    'I removed the seal from the gate. People still came to ask me for help. It seems the work survives the title.',
    'I am helping Sable check the new records. We disagree every afternoon. We have finished more work than the old council did in a year.',
  ],
  edrin:[
    'There is a copper road east of your home. I remember drawing it before you were born.',
    'You found the other mask. I meant to spare you the knowledge of what a choice can cost. That was the first choice I took away.',
    'The observatory is quiet. I can no longer hear Ilvara counting the years. I had forgotten how tired she sounded.',
    'Orris has let a name fall. I thought the Engine would break if any one of us loosened our grip.',
    'You allowed the court to disagree. The Engine is full of that sound now. It frightens me less than I expected.',
    'I kept a place for you beside the map. I am beginning to understand that a place becomes a cage when it is the only one offered.',
    'Tomorrow I will help Vesper mend the workshop roof. I have never repaired something small before. I would like to learn.',
  ],
};
for (const npc of npcs) {
  if (companionActs[npc.id]) npc.lines.acts = companionActs[npc.id].map(line => [line]);
}

export const storyChoices = {
  mercy:'Spare a surrendered enemy instead of striking again.',
  rescuedCamp:'Release a captive in an occupied camp.',
  reconciledSiblings:'Bring the Gull Needle’s account and the lost pendant to both harbor siblings.',
  savedOrchard:'Return to Eska after the Hanging Orchard is restored.',
};

// This only selects authored text. The simulation owns whether a choice was made.
export function resolveEnding(flags = {}) {
  const passages = [...ending.paragraphs];
  const consequences = [];
  if (flags.mercy) consequences.push('At the open gate, a former enemy leaves down a weapon. Someone once gave them enough time to choose another life.');
  if (flags.rescuedCamp) consequences.push('The people freed from the camps carry new lamps along the roads. One waits on every dangerous crossing.');
  if (flags.reconciledSiblings) consequences.push('Petrel and Orrin repair the harbor light together. They disagree about the lens. Neither leaves.');
  if (flags.savedOrchard) consequences.push('Eska ties a blank nameplate to the new tree in the capital. “For whoever comes next,” she tells Jun.');
  passages.splice(passages.length-2,0,...consequences);
  return {...ending,paragraphs:passages};
}
