import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../components/ui/Button";
import { Badge, statusTone } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Field";
import { EmptyState } from "../components/ui/Feedback";
import { LanguageSwitcher } from "../components/layout/LanguageSwitcher";

describe("Button", () => {
  it("calls the click handler", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is disabled while it is loading", () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("does not fire the click handler when disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Badge", () => {
  it("gives a published status a success tone", () => {
    expect(statusTone("PUBLISHED")).toBe("success");
    expect(statusTone("REJECTED")).toBe("danger");
    expect(statusTone("PENDING_REVIEW")).toBe("warning");
  });

  it("renders its children", () => {
    render(<Badge tone="brand">Published</Badge>);
    expect(screen.getByText("Published")).toBeInTheDocument();
  });
});

describe("Card", () => {
  it("renders a heading and body", () => {
    render(
      <Card>
        <CardHeader title="Circulars" description="Every circular" />
        <p>Body</p>
      </Card>,
    );
    expect(screen.getByRole("heading", { name: "Circulars" })).toBeInTheDocument();
    expect(screen.getByText("Body")).toBeInTheDocument();
  });
});

describe("form fields", () => {
  it("shows the validation error and marks the field as invalid", () => {
    render(<Input label="Email" error="Enter a valid email address." value="" onChange={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email address.");
    expect(screen.getByLabelText(/Email/)).toHaveAttribute("aria-invalid", "true");
  });

  it("associates the label with the input", () => {
    render(<Input label="Full name" value="Tanvir" onChange={() => {}} />);
    expect(screen.getByLabelText("Full name")).toHaveValue("Tanvir");
  });

  it("renders select options", () => {
    render(
      <Select
        label="Curriculum"
        value="BANGLA_MEDIUM"
        onChange={() => {}}
        options={[
          { value: "BANGLA_MEDIUM", label: "Bangla medium" },
          { value: "ENGLISH_MEDIUM", label: "English medium" },
        ]}
      />,
    );
    expect(screen.getByRole("option", { name: "English medium" })).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("explains what is missing", () => {
    render(<EmptyState title="No circulars yet" body="Create your first circular." />);
    expect(screen.getByText("No circulars yet")).toBeInTheDocument();
    expect(screen.getByText("Create your first circular.")).toBeInTheDocument();
  });
});

describe("LanguageSwitcher", () => {
  it("offers English and Bangla and switches the interface language", async () => {
    render(<LanguageSwitcher />);
    const bangla = screen.getByRole("button", { name: "বাংলা" });
    const english = screen.getByRole("button", { name: "EN" });

    expect(bangla).toBeInTheDocument();
    expect(english).toBeInTheDocument();

    await userEvent.click(english);
    expect(window.localStorage.getItem("tuitionbondhu.locale")).toBe("en");
  });
});
