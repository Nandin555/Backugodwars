// Solid footprints for the phase-one island landmarks.
// Kept separate from rendering so movement, camera checks and CPU routing share
// the same collision source. Decorative foliage and low props remain passable.
const rectangle=(x,z,w,d,h=3,base=0)=>({x,z,w,d,h,base});

export const ISLAND_COLLIDERS=[
  // Frostline lookout tower
  rectangle(-22,-22,3.1,3.1,4.4),
  // Northpoint Works: three enclosed industrial structures and storage tanks
  rectangle(18,-25,5,4,4),
  rectangle(25,-20,5,5,3),
  rectangle(19,-17,4,4,2.7),
  rectangle(27,-26,2.2,2.2,3.4),
  rectangle(28,-22,1.6,1.6,2.8),
  rectangle(17,-20,1.8,1.8,3.2),
  // Farm shed: solid shell with a walkable front entrance.
  rectangle(-4.42,23,.16,4,2.5),rectangle(.42,23,.16,4,2.5),
  rectangle(-2,21.08,5,.16,2.5),rectangle(-3.6,24.92,1.8,.16,2.5),rectangle(-.4,24.92,1.8,.16,2.5),
  // Central-quarter shops: three solid walls and a wide, walkable front entrance.
  rectangle(-12.48,-19, .24,4.8,3.3),rectangle(-7.52,-19,.24,4.8,3.3),rectangle(-10,-21.28,5.2,.24,3.3),
  rectangle(-11.82,-16.72,1.56,.24,3.3),rectangle(-8.18,-16.72,1.56,.24,3.3),
  rectangle(7.52,-19,.24,4.8,3.3),rectangle(12.48,-19,.24,4.8,3.3),rectangle(10,-21.28,5.2,.24,3.3),
  rectangle(8.18,-16.72,1.56,.24,3.3),rectangle(11.82,-16.72,1.56,.24,3.3),
  // Central-quarter block buildings
  rectangle(-3,-19,4.2,3.6,3.2),
  rectangle(4,-19,4.2,3.6,3.2),
  rectangle(-4,-12,4.2,3.6,3.2),
  rectangle(4,-12,4.2,3.6,3.2),
  // Beacon base and pier supports
  rectangle(25,5,1.1,1.1,3.2),
  ...Array.from({length:6},(_,i)=>rectangle(23,.8+i*1.25,.18,.18,.6))
];
