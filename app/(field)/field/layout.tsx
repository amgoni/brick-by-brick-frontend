import { FieldTabBar } from "@/components/field/field-shell";

/*
 * The field app, for phones on site: no sidebar, a tab bar along the bottom.
 * On a bigger screen it keeps a phone's width, in the middle.
 */
export default function FieldLayout({ children }: LayoutProps<"/field">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-surface-muted md:border-x md:border-line">
      <div className="flex flex-1 flex-col">{children}</div>
      <FieldTabBar />
    </div>
  );
}
