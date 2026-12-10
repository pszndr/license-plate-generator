export default {
  locales: ["pt-BR", "es", "en-US"],
  extract: {
    input: "src/**/*.{ts,tsx}",
    output: "src/locales/{{language}}/{{namespace}}.json"
  }
};
