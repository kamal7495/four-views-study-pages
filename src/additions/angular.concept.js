{id:'defer',short:'Defer',title:`Deferred loading with @defer`,
 body:[
  `A [[@defer]] block loads part of a template lazily. The standalone components inside it are split into a separate chunk and downloaded only when a trigger fires: [[on viewport]], [[on idle]] (the default), [[on interaction]], [[on hover]], [[on timer(2s)]], or a condition with [[when]].`,
  `[[@placeholder]] shows before loading starts, [[@loading]] shows while the chunk downloads, and [[@error]] shows if it fails. A component is only split out if nothing outside the block in the same template uses it.`],
 analogy:`Lazy initialisation for UI: the code and the component are created only when someone is about to need them, much like a class that is loaded on first use.`,
 codes:[{file:'book-detail.component.html',lang:'xml',code:`<h2>{{ book().title }}</h2>

@defer (on viewport) {
  <app-reviews [bookId]="book().id" />
} @placeholder {
  <p>Reviews</p>
} @loading (minimum 300ms) {
  <p>Loading reviews...</p>
} @error {
  <p>Could not load reviews.</p>
}`}],
 say:`I wrap heavy, below-the-fold components in @defer with a viewport trigger, so the first load stays small.`}
