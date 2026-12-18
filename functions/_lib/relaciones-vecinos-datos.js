// functions/_lib/relaciones-vecinos-datos.js — lo escribe el robot de las
// cámaras (scripts/oleaje-camaras/medir-espuma.mjs, escribirRelaciones):
// cociente histórico orilla A / orilla B entre cámaras cercanas, por tamaño
// de mar. Lo usa la regla de vecinos (coherencia-vecinos.js). No editar a mano.
export default {
 "generado": "2026-12-18T10:10:27.898Z",
 "radioKm": 40,
 "nMin": 8,
 "pares": {
  "bakio|castrourdiales": {
   "pequeno": {
    "log": 0.916,
    "mad": 0,
    "n": 32
   },
   "medio": {
    "log": 0.916,
    "mad": 0,
    "n": 21
   }
  },
  "bakio|deba": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 45
   },
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 26
   }
  },
  "bakio|mutriku": {
   "pequeno": {
    "log": 0.916,
    "mad": 0,
    "n": 9
   }
  },
  "bakio|sopelana": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 36
   },
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 39
   }
  },
  "berria|castrourdiales": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 109
   },
   "grande": {
    "log": 0.805,
    "mad": 0.805,
    "n": 16
   },
   "medio": {
    "log": 0,
    "mad": 0,
    "n": 40
   }
  },
  "berria|sopelana": {
   "pequeno": {
    "log": -0.916,
    "mad": 0,
    "n": 66
   },
   "grande": {
    "log": 0,
    "mad": 0.347,
    "n": 14
   },
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 99
   }
  },
  "castrourdiales|sopelana": {
   "pequeno": {
    "log": -0.916,
    "mad": 0,
    "n": 45
   },
   "grande": {
    "log": -0.916,
    "mad": 0.458,
    "n": 14
   },
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 40
   }
  },
  "deba|donostia": {
   "pequeno": {
    "log": 0.916,
    "mad": 0,
    "n": 26
   },
   "grande": {
    "log": 0,
    "mad": 0,
    "n": 12
   },
   "medio": {
    "log": 0,
    "mad": 0.458,
    "n": 8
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
    "n": 12
   }
  },
  "deba|orio": {
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 30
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
    "mad": 0.916,
    "n": 126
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
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 16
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
    "n": 32
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 35
   }
  },
  "donostia|orio": {
   "pequeno": {
    "log": -0.916,
    "mad": 0,
    "n": 10
   }
  },
  "donostia|zarautz": {
   "medio": {
    "log": -0.458,
    "mad": 0.458,
    "n": 22
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 44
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
    "n": 21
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
    "n": 21
   }
  },
  "hondarribia|orio": {
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 50
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 74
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
    "n": 313
   },
   "grande": {
    "log": -0.916,
    "mad": 0,
    "n": 115
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 365
   }
  },
  "hondarribia|zumaia": {
   "medio": {
    "log": -0.916,
    "mad": 0,
    "n": 53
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
  "mutriku|zarautz": {
   "pequeno": {
    "log": -0.916,
    "mad": 0,
    "n": 8
   }
  },
  "orio|zarautz": {
   "medio": {
    "log": 0,
    "mad": 0.916,
    "n": 17
   },
   "pequeno": {
    "log": 0,
    "mad": 0,
    "n": 40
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
    "n": 37
   },
   "grande": {
    "log": 0,
    "mad": 0,
    "n": 24
   }
  }
 }
};
