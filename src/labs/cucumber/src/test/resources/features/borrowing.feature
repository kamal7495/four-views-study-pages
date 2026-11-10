Feature: Borrowing books
  Members borrow books from the library. A book can be on loan to one member
  at a time, and a member may hold at most 3 books.

  Background:
    Given the library has these books:
      | title         | author          |
      | Dune          | Frank Herbert   |
      | Neuromancer   | William Gibson  |
      | Emma          | Jane Austen     |
      | Middlemarch   | George Eliot    |
    And today is 2026-11-10

  Scenario: A member borrows an available book
    When "alice" borrows "Dune"
    Then the loan is accepted
    And the book is due back on 2026-11-24

  Scenario: A book that is already on loan cannot be borrowed
    Given "bob" has borrowed "Dune"
    When "alice" borrows "Dune"
    Then the loan is refused because "Dune is already on loan"

  Rule: A member may hold at most 3 books at a time

    Scenario Outline: Borrowing with <held> books already on loan
      Given "alice" already has <held> books on loan
      When "alice" borrows "Middlemarch"
      Then the loan is <outcome>

      Examples:
        | held | outcome  |
        | 0    | accepted |
        | 2    | accepted |
        | 3    | refused  |
