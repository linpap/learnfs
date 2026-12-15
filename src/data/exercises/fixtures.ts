// What the runner needs around the learner's code for each exercise.

// CSS exercises: the page the learner's stylesheet is applied to.
export const CSS_FIXTURES: Record<number, string> = {
  4: '<button class="btn">Click me</button>',
  5: '<div class="center-flex"><div>Centered content</div></div>',
  6: '<div class="card"><h3 class="card-title">Card title</h3><p class="card-text">Some text inside the card.</p></div>',
  7: '<div class="grid"><div>Item 1</div><div>Item 2</div><div>Item 3</div><div>Item 4</div></div>',
  8: '<div class="themed-box">Light theme</div><div class="dark"><div class="themed-box">Dark theme</div></div>',
  9: '<div class="spinner"></div>',
  10: '<nav class="navbar"><div class="logo">Logo</div><ul class="nav-links"><li><a href="#">Home</a></li><li><a href="#">About</a></li><li><a href="#">Contact</a></li></ul></nav>',
};

// React exercises: the JSX to mount. An exercise without an entry is a hook,
// so its tests are evaluated while a component renders.
export const REACT_FIXTURES: Record<number, string> = {
  26: '<Counter />',
  27: '<Toggle />',
  28: '<TodoList />',
  29: '<UserList />',
  30: '<SignupForm />',
  31: '<ThemeProvider><ThemedComponent /></ThemeProvider>',
  33: '<TodoApp />',
  34: '<FilteredList />',
  35: '<App />',
};
