// Reparto de los libros en las baldas de la librería, sin partir sagas.

// Agrupa los libros de cada saga en el sitio del primero. No corta una saga aunque se pase del límite.
export function juntos(books,groupOf,max=Infinity){const groups=new Map();
  for(const b of books){const g=groupOf(b);groups.has(g)?groups.get(g).push(b):groups.set(g,[b])}
  const out=[];let n=0;for(const g of groups.values()){if(n>=max)break;out.push(g);n+=g.length}return out}

// Cada grupo es una lista de { w }. Una saga que no cabe en lo que queda empieza en la balda siguiente; si no
// cabe en ninguna, sigue en las de debajo. «reserva» es el sitio que algunas baldas guardan para un adorno:
// lo respetan los libros sueltos, pero nunca parte una saga.
export function colocar(groups,{ancho,hueco,reserva=()=>0}){const rows=[];let items=[],used=0;
  const end=adorno=>{rows.push({items,libre:ancho-used,adorno});items=[];used=0};
  const add=i=>{items.push(i);used+=i.w+hueco};
  for(const g of groups){const saga=g.length>1,total=g.reduce((s,i)=>s+i.w+hueco,-hueco),keep=reserva(rows.length);
    if(items.length&&used+total>ancho-(saga?0:keep))end(saga||keep>0);
    for(const i of g){if(items.length&&used+i.w>ancho)end(false);add(i)}}
  if(items.length)end(true);return rows}
