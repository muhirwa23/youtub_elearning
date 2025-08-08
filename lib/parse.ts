/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
/* tslint:disable */

export const parseJSON = (str: string) => {
  let jsonString = str.trim();

  // Handle markdown-wrapped JSON, which can sometimes be returned by the model.
  if (jsonString.startsWith('```json') && jsonString.endsWith('```')) {
    jsonString = jsonString.substring(7, jsonString.length - 3).trim();
  }

  try {
    return JSON.parse(jsonString);
  } catch (error) {
    console.error('Failed to parse JSON string:', jsonString);
    console.error('Original string from model:', str);
    // Re-throw the error with more context for easier debugging.
    throw new Error(`JSON parsing failed: ${error.message}`);
  }
};

export const parseHTML = (str: string, opener: string, closer: string) => {
  const start = str.indexOf('<!DOCTYPE html>');
  const end = str.lastIndexOf(closer);
  return str.substring(start, end);
};
