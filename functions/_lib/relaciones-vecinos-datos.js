// functions/_lib/relaciones-vecinos-datos.js — lo escribe el robot de las
// cámaras (scripts/oleaje-camaras/medir-espuma.mjs, escribirRelaciones):
// cociente histórico orilla A / orilla B entre cámaras cercanas, por tamaño
// de mar. Lo usa la regla de vecinos (coherencia-vecinos.js). No editar a mano.
export default {
 "generado": "2026-12-04T22:37:27.549Z",
 "radioKm": 40,
 "nMin": 8,
 "pares": {
  "bakio|castrourdiales": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 24
   },
   "medio": {
    "log": 0.916,
    "mad": 0,
    "n": 12
   }
  },
  "bakio|deba": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 13
   },
   "medio": {
    "log": 0.693,
    "mad": 0.223,
    "n": 15
   }
  },
  "bakio|sopelana": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 11
   },
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 23
   }
  },
  "berria|castrourdiales": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 91
   },
   "grande": {
    "log": 0.805,
    "mad": 0.805,
    "n": 16
   },
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 33
   }
  },
  "berria|sopelana": {
   "pequeno": {
    "log": -0.916,
    "mad": 0,
    "n": 27
   },
   "grande": {
    "log": 0,
    "mad": 0.347,
    "n": 14
   },
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 76
   }
  },
  "castrourdiales|sopelana": {
   "pequeno": {
    "log": -0.916,
    "mad": 0,
    "n": 40
   },
   "grande": {
    "log": -0.916,
    "mad": 0.458,
    "n": 14
   },
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 24
   }
  },
  "deba|donostia": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 11
   },
   "grande": {
    "log": 0,
    "mad": 0,
    "n": 12
   }
  },
  "deba|getaria": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 8
   }
  },
  "deba|mutriku": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 8
   }
  },
  "deba|orio": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 19
   },
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 9
   }
  },
  "deba|zarautz": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 59
   },
   "medio": {
    "log": -0.693,
    "mad": 0.223,
    "n": 76
   },
   "grande": {
    "log": 0,
    "mad": 0.693,
    "n": 28
   }
  },
  "deba|zumaia": {
   "medio": {
    "log": 0,
    "mad": 0.916,
    "n": 31
   },
   "grande": {
    "log": 0,
    "mad": 0.693,
    "n": 15
   }
  },
  "donostia|hondarribia": {
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 26
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 14
   }
  },
  "donostia|zarautz": {
   "medio": {
    "log": 0,
    "mad": 0.458,
    "n": 18
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 22
   }
  },
  "getaria|hondarribia": {
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 8
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 20
   }
  },
  "getaria|orio": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 9
   }
  },
  "getaria|zarautz": {
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 12
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 20
   }
  },
  "hondarribia|orio": {
   "medio": {
    "log": -0.458,
    "mad": 0.458,
    "n": 40
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 45
   },
   "grande": {
    "log": -0.916,
    "mad": 0,
    "n": 14
   }
  },
  "hondarribia|zarautz": {
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 268
   },
   "grande": {
    "log": -0.916,
    "mad": 0,
    "n": 115
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 187
   }
  },
  "hondarribia|zumaia": {
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 33
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 9
   },
   "grande": {
    "log": -0.916,
    "mad": 0,
    "n": 49
   }
  },
  "orio|zarautz": {
   "medio": {
    "log": 0,
    "mad": 0.458,
    "n": 8
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 21
   }
  },
  "zarautz|zumaia": {
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 59
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 15
   },
   "grande": {
    "log": 0,
    "mad": 0,
    "n": 24
   }
  }
 }
};
