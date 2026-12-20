# Specify a safe increment

Return to the counter. The new requirement is to add exactly one and return another byte. Start with the largest possible result, 255. Subtract one to find the largest permitted input, 254. You have just derived the condition the caller must meet.

Open lesson 3, `A safe increment`, or run `unrattle learn 3`. Read the helper before looking at `main`.

```rattle
#[total]
pub fn next(n: u8) -> u8
    requires { n < 255 }
    ensures { result ≡ n + 1 }
{
    n + 1
}
```

## Separate the two obligations

The signature says that `next` takes one byte and returns a byte. The clause beginning with `requires` is the caller's responsibility. Every call must establish that its input is below 255. The function may assume this fact when adding one.

The clause beginning with `ensures` is the function's responsibility. In AnTT, `≡` means equality. The returned value must equal the mathematical sum of the input and one. The final expression in the body supplies that value. The attribute `#[total]` also requires freedom from panic and termination under fair scheduling.

## Repair the caller

Run the starter with `next(255)`. The argument fits in a byte, yet it violates the precondition. Change the call to `next(254)` and keep both clauses intact. The program should print 255.

The preview evaluates this particular call. Native Rattle checks contracts during a proof-enabled build. The clauses themselves add no runtime guard. For every permitted input, the sum is at most 255, so the addition fits. Its exact value also matches the promised result. These are separate facts.

## Practice

If the helper must add two and still return a byte, what strict upper bound belongs in `requires`?

## Compare two implementations

Exercise 4 asks you to return the larger of two inputs. In an `if` expression the selected branch supplies the value. Test one pair in both orders. If the function returns the second argument every time, it will appear correct for (3, 8) and fail for (8, 3).

Why are two lower bounds insufficient? A helper that always returns 255 meets both lower bounds for every byte pair. The third clause uses `⊎` to require equality with at least one input. Together these promises describe the maximum, including ties. Trace one unequal pair and one tie to check your understanding.

## Official references

- [Rattle contracts and proofs](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md)
- [How the compiler generates proof goals](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/compiler/proving/derivation/README.md)
