declare module "randexp" {
  export default class RandExp {
    constructor(regexp: RegExp);
    gen(): string;
  }
}
