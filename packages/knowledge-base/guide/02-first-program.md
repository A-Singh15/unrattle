# Print your first line

Open lesson 1, `Hello, Rattle!`, in the playground and load the exercise into the editor. In a terminal, use `unrattle learn 1`. The exercise has one deliberate mistake. Run it once before changing anything.

```rattle
#[unconfined]
fn main() {
    println!("Hello, Rattle!";
}
```

## Read the program from the outside in

The program begins in a function called `main`. The keyword `fn` declares the function. Its empty parentheses mean that it takes no arguments. The curly braces enclose the instructions that run when the function starts.

The line above the function is an attribute. In plain Rattle, `#[unconfined]` permits the function to perform input and output, including writing to the console. Later you will leave that permission on `main` and give a separate calculation a stronger guarantee.

The exclamation mark in `println!` identifies a macro. The compiler expands the macro into code that writes a line. The quotation marks surround the message itself. The exclamation mark inside the quotes is part of the greeting.

## Repair the first diagnostic

The preview reports an unexpected semicolon. Read left from that position until you reach the opening parenthesis. The closing quote ends the message, but the macro call still needs its closing parenthesis. Insert `)` just before the semicolon.

```rattle
println!("Hello, Rattle!");
```

Run again. The output should contain `Hello, Rattle!` on one line. In the terminal tutor, you can edit the file it names and press Enter, or enter the replacement line directly as `3 println!("Hello, Rattle!");`.

## Practice

Which exclamation mark could you remove to make the greeting quieter while keeping the macro call valid?

## Official references

- [Rattle language guide](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md)
- [Rattle language reference](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/REFERENCE.md)
