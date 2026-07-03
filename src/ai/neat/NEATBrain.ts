import { NEATGenome } from './NEATGenome';

export class NEATBrain {
  constructor(readonly genome:NEATGenome){}
  forward(input:number[]):number[]{return this.genome.evaluate(input);}
}
