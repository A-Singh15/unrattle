# Plan a rack and a test queue

Use two small programs to plan a lab run. Start in the browser by opening Examples 06 and 07. To keep the programs on disk, run the following commands in an empty folder.

```sh
unrattle example 06 rack
unrattle example 07 queue
(cd rack && unrattle run --preview)
(cd queue && unrattle run --preview)
```

## Set a budget

In example 06, twelve servers at 450 watts each give an estimated load of 5,400 watts. The example compares that number with 6,000. These are fictional inputs for an arithmetic exercise. A real electrical design needs additional limits and measurements.

Predict the results for 13 and 14 servers, then edit the first argument to `rack_watts`. Does a load above the budget violate the helper's contract? Look carefully. The precondition protects the multiplication from overflowing a 16-bit value. The comparison in `main` answers a separate question about the budget.

For a new requirement, reserve 600 of the 6,000 units. Change the available budget to 5,400. Add boundary assertions checking that 12 servers fit exactly and 13 exceed it at 450 each. In a terminal, run `unrattle check --preview` inside `rack` to include the tests.

## Pack the queue

Example 07 runs eight jobs at a time. Nineteen jobs require three batches. The contract says that all the jobs fit and fewer than eight positions are wasted. Change `jobs` to 16, then 17. A partially full batch costs a whole run.

Try 65,529 next. Adding seven would exceed 65,535, so the caller cannot meet the precondition. To double the capacity to 16, add 15 before dividing by 16. Update both occurrences of the capacity in the postcondition and change the upper input bound to 65,520. Replace the boundary tests with cases for 0, 1, 16, 17 and 65,520 jobs. Expect 0, 1, 1, 2 and 4,095 batches.

## Finish the project

Keep one passing case, one boundary case and a separate intentionally invalid input for each program. Restore legal calls before the native build. Use chapter 07's shell pattern to check both projects after each change. Record which properties follow from the contracts and which depend on your example inputs.

## Official references

- [Arithmetic proof obligations](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md#operators-need-proofs)
- [Rattle test runner](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/runner/README.md)
