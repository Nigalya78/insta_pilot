/**
 * Courier Provider Registry & Factory
 */

import { CourierProviderType } from "@prisma/client";
import { CourierProviderAdapter } from "../types";
import { ManualCourierProvider } from "./manual";
import { ShiprocketCourierProvider, ShiprocketCredentials } from "./shiprocket";

/**
 * Returns the appropriate courier provider adapter based on requested type and workspace config
 */
export function getCourierProvider(
  providerType: CourierProviderType,
  credentials?: ShiprocketCredentials
): CourierProviderAdapter {
  switch (providerType) {
    case CourierProviderType.SHIPROCKET:
      return new ShiprocketCourierProvider(credentials);

    case CourierProviderType.MANUAL:
    case CourierProviderType.CUSTOM:
    default:
      return new ManualCourierProvider();
  }
}

