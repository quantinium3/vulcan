import * as z from "zod";

const HOSTNAME =
  /^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(?:\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$/;

function isHost(value: string): boolean {
  const bare = value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
  return (
    z.ipv4().safeParse(bare).success ||
    z.ipv6().safeParse(bare).success ||
    HOSTNAME.test(bare)
  );
}

export const serverSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(64, "Name must be at most 64 characters"),
  host: z
    .string()
    .trim()
    .min(1, "Host is required")
    .refine(isHost, "Enter an IPv4 address, an IPv6 address, or a hostname"),
  port: z
    .string()
    .trim()
    .regex(/^\d+$/, "Port must be a number")
    .transform(Number)
    .refine((port) => port >= 1 && port <= 65535, "Port must be between 1 and 65535"),
  username: z
    .string()
    .trim()
    .min(1, "Username is required"),
  private_key_path: z
    .string()
    .trim()
    .min(1, "Select your private key file")
    .refine((value) => value.startsWith("/"), "Private key path must be absolute"),
  passphrase: z.string(),
});

export type ServerFormValues = {
  name: string;
  host: string;
  port: string;
  username: string;
  private_key_path: string;
  passphrase: string;
};

export const defaultServerValues: ServerFormValues = {
  name: "",
  host: "",
  port: "22",
  username: "root",
  private_key_path: "",
  passphrase: "",
};
