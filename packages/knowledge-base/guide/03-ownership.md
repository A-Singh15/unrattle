# A byte and its owner

In lesson 2, `The byte limit`, the message gives way to a number. Start the exercise in the playground or run `unrattle learn 2`. Read the binding before running it.

```rattle
let count: u8 = 256;
println!("{}", count);
```

The keyword `let` gives a value a name. The type after the colon tells you which values are possible. In `u8`, the letter stands for unsigned and the number counts bits. Eight bits have 256 distinct patterns. Zero uses one of them, leaving 255 positive integers.

Run the starter. The error points to the number because 256 falls just outside the range. Replace only that number with the largest legal value. The braces in `"{}"` mark where the printed value goes. Expect the output `255`.

## Follow a value through a program

A type also helps determine how a program may use a value. Try this fragment inside `main` in a separate copy of the exercise.

```rattle
let count: u8 = 255;
let snapshot: u8 = count;
println!("{}", count);
println!("{}", snapshot);
```

A byte implements `Copy`, so both names remain available. For a value without `Copy`, assigning it to another name generally transfers ownership. The earlier name can no longer supply that value.

A function can borrow a value instead. A shared borrow, written `&T`, permits readers. A mutable borrow, written `&mut T`, requires exclusive access. In plain Rattle, a linear value must be consumed exactly once. A type with `Drop` can also leave scope. These ownership rules need the native checker.

## Practice

A function only needs to read a large collection, and the caller needs it afterward. Which kind of borrow would you choose?

## Official references

- [Rattle types and ownership](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md)
- [How the borrow checker tracks loans](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/compiler/borrowck/README.md)
