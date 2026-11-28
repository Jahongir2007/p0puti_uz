import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { PriceInput } from "./priceInput.component";

// Holds the digits like the pages do, and reports every change
function Field({ initial = "", onChange = () => {} }) {
  const [price, setPrice] = useState(initial);
  return (
    <PriceInput
      aria-label="Narx"
      value={price}
      onChange={(v) => {
        setPrice(v);
        onChange(v);
      }}
    />
  );
}
const input = () => screen.getByRole("textbox", { name: "Narx" });
const NBSP = "\u00A0";

describe("PriceInput", () => {
  it("shows thousands split by spaces, and gives the page plain digits", () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);
    fireEvent.change(input(), { target: { value: "150000" } });
    expect(input().value).toBe(`150${NBSP}000`);
    expect(onChange).toHaveBeenLastCalledWith("150000");
  });

  it("regroups as you type", () => {
    render(<Field initial="1000" />);
    expect(input().value).toBe(`1${NBSP}000`);
    fireEvent.change(input(), { target: { value: `1${NBSP}0000` } }); // a zero typed at the end
    expect(input().value).toBe(`10${NBSP}000`);
  });

  it("keeps the caret after the same digit when the spaces move", () => {
    render(<Field initial="100000" />);
    input().focus();
    // "100 000", a 5 typed after the "1": "15|00 000" regroups to "1 5|00 000", caret still after the 5
    fireEvent.change(input(), { target: { value: `1500${NBSP}000`, selectionStart: 2, selectionEnd: 2 } });
    expect(input().value).toBe(`1${NBSP}500${NBSP}000`);
    expect(input().selectionStart).toBe(3);
  });

  it("ignores letters, signs and leading zeros", () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);
    fireEvent.change(input(), { target: { value: "-00a12b5" } });
    expect(onChange).toHaveBeenLastCalledWith("125");
    expect(input().value).toBe("125");
  });

  it("won't go over 10 000 000 so‘m, the server's limit", () => {
    const onChange = vi.fn();
    render(<Field initial="9000000" onChange={onChange} />);
    fireEvent.change(input(), { target: { value: "90000000" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input().value).toBe(`9${NBSP}000${NBSP}000`);
    fireEvent.change(input(), { target: { value: "10000000" } });
    expect(onChange).toHaveBeenLastCalledWith("10000000");
  });

  it("can be emptied, and opens the number keypad on phones", () => {
    const onChange = vi.fn();
    render(<Field initial="500" onChange={onChange} />);
    fireEvent.change(input(), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(input().value).toBe("");
    expect(input().getAttribute("inputmode")).toBe("numeric");
  });
});
