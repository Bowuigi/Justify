type Path = Array<string | number>;
type Errors = Array<{ path: Path; message: string; suggestions: Array<string> }>;
export type ValidationResult = { success: true } | { success: false; errors: Errors };

export function validate(data: unknown): ValidationResult {
  const path: /* mutable */ Path = [];
  const errors: /* mutable */ Errors = [];

  validateMain(data, path, errors);

  if (errors.length > 0) {
    return { success: false, errors };
  }
  return { success: true };
}

function validateMain(data: unknown, path: Path, errors: Errors): void {
  if (
    typeof data === 'object' &&
    data !== null &&
    Object.getPrototypeOf(data) === Object.prototype
  ) {
    if ('solutions' in data) {
      ((data: unknown): void => {
        path.push('solutions');
        if (Array.isArray(data)) {
          for (const [key, value] of data.entries()) {
            path.push(key);
            const data = value;
            if (
              typeof data === 'object' &&
              data !== null &&
              Object.getPrototypeOf(data) === Object.prototype
            ) {
              if ('variables' in data) {
                ((data: unknown): void => {
                  path.push('variables');
                  if (
                    typeof data === 'object' &&
                    data !== null &&
                    Object.getPrototypeOf(data) === Object.prototype
                  ) {
                    for (const [key, value] of Object.entries(data)) {
                      path.push(key);
                      const data = value;
                      if (typeof key === 'string') {
                        validate_derivation_term(data, path, errors);
                      } else {
                        errors.push({
                          path: [...path],
                          message: `expected string key, got ${key === null ? 'null' : typeof key}`,
                          suggestions: [],
                        });
                      }
                      path.pop();
                    }
                  } else {
                    errors.push({
                      path: [...path],
                      message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                      suggestions: [],
                    });
                  }
                  path.pop();
                })(data.variables);
              } else {
                errors.push({
                  path: [...path],
                  message: `missing required property "variables"`,
                  suggestions: [],
                });
              }
              if ('constraints' in data) {
                ((data: unknown): void => {
                  path.push('constraints');
                  if (
                    typeof data === 'object' &&
                    data !== null &&
                    Object.getPrototypeOf(data) === Object.prototype
                  ) {
                    if ('neq' in data) {
                      ((data: unknown): void => {
                        path.push('neq');
                        if (Array.isArray(data)) {
                          for (const [key, value] of data.entries()) {
                            path.push(key);
                            const data = value;
                            if (
                              typeof data === 'object' &&
                              data !== null &&
                              Object.getPrototypeOf(data) === Object.prototype
                            ) {
                              if ('a' in data) {
                                ((data: unknown): void => {
                                  path.push('a');
                                  validate_derivation_term(data, path, errors);
                                  path.pop();
                                })(data.a);
                              } else {
                                errors.push({
                                  path: [...path],
                                  message: `missing required property "a"`,
                                  suggestions: [],
                                });
                              }
                              if ('b' in data) {
                                ((data: unknown): void => {
                                  path.push('b');
                                  validate_derivation_term(data, path, errors);
                                  path.pop();
                                })(data.b);
                              } else {
                                errors.push({
                                  path: [...path],
                                  message: `missing required property "b"`,
                                  suggestions: [],
                                });
                              }
                              {
                                /* properties */ const dataKeys = new Set(Object.keys(data));
                                const allowedKeys = new Set(['a', 'b']);
                                const extraKeys = dataKeys.difference(allowedKeys);
                                if (extraKeys.size > 0) {
                                  errors.push({
                                    path: [...path],
                                    message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
                                    suggestions: [...allowedKeys],
                                  });
                                }
                              }
                            } else {
                              errors.push({
                                path: [...path],
                                message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                                suggestions: [],
                              });
                            }
                            path.pop();
                          }
                        } else {
                          errors.push({
                            path: [...path],
                            message: `expected array, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                            suggestions: [],
                          });
                        }
                        path.pop();
                      })(data.neq);
                    } else {
                      errors.push({
                        path: [...path],
                        message: `missing required property "neq"`,
                        suggestions: [],
                      });
                    }
                    if ('not_con' in data) {
                      ((data: unknown): void => {
                        path.push('not_con');
                        if (Array.isArray(data)) {
                          for (const [key, value] of data.entries()) {
                            path.push(key);
                            const data = value;
                            if (
                              typeof data === 'object' &&
                              data !== null &&
                              Object.getPrototypeOf(data) === Object.prototype
                            ) {
                              if ('from' in data) {
                                ((data: unknown): void => {
                                  path.push('from');
                                  validate_identifier(data, path, errors);
                                  path.pop();
                                })(data.from);
                              } else {
                                errors.push({
                                  path: [...path],
                                  message: `missing required property "from"`,
                                  suggestions: [],
                                });
                              }
                              if ('tag' in data) {
                                ((data: unknown): void => {
                                  path.push('tag');
                                  validate_identifier(data, path, errors);
                                  path.pop();
                                })(data.tag);
                              } else {
                                errors.push({
                                  path: [...path],
                                  message: `missing required property "tag"`,
                                  suggestions: [],
                                });
                              }
                              if ('term' in data) {
                                ((data: unknown): void => {
                                  path.push('term');
                                  validate_derivation_term(data, path, errors);
                                  path.pop();
                                })(data.term);
                              } else {
                                errors.push({
                                  path: [...path],
                                  message: `missing required property "term"`,
                                  suggestions: [],
                                });
                              }
                              {
                                /* properties */ const dataKeys = new Set(Object.keys(data));
                                const allowedKeys = new Set(['from', 'tag', 'term']);
                                const extraKeys = dataKeys.difference(allowedKeys);
                                if (extraKeys.size > 0) {
                                  errors.push({
                                    path: [...path],
                                    message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
                                    suggestions: [...allowedKeys],
                                  });
                                }
                              }
                            } else {
                              errors.push({
                                path: [...path],
                                message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                                suggestions: [],
                              });
                            }
                            path.pop();
                          }
                        } else {
                          errors.push({
                            path: [...path],
                            message: `expected array, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                            suggestions: [],
                          });
                        }
                        path.pop();
                      })(data.not_con);
                    } else {
                      errors.push({
                        path: [...path],
                        message: `missing required property "not_con"`,
                        suggestions: [],
                      });
                    }
                    {
                      /* properties */ const dataKeys = new Set(Object.keys(data));
                      const allowedKeys = new Set(['neq', 'not_con']);
                      const extraKeys = dataKeys.difference(allowedKeys);
                      if (extraKeys.size > 0) {
                        errors.push({
                          path: [...path],
                          message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
                          suggestions: [...allowedKeys],
                        });
                      }
                    }
                  } else {
                    errors.push({
                      path: [...path],
                      message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                      suggestions: [],
                    });
                  }
                  path.pop();
                })(data.constraints);
              } else {
                errors.push({
                  path: [...path],
                  message: `missing required property "constraints"`,
                  suggestions: [],
                });
              }
              if ('derivation' in data) {
                ((data: unknown): void => {
                  path.push('derivation');
                  validate_derivation(data, path, errors);
                  path.pop();
                })(data.derivation);
              }
              {
                /* properties */ const dataKeys = new Set(Object.keys(data));
                const allowedKeys = new Set(['variables', 'constraints', 'derivation']);
                const extraKeys = dataKeys.difference(allowedKeys);
                if (extraKeys.size > 0) {
                  errors.push({
                    path: [...path],
                    message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
                    suggestions: [...allowedKeys],
                  });
                }
              }
            } else {
              errors.push({
                path: [...path],
                message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                suggestions: [],
              });
            }
            path.pop();
          }
        } else {
          errors.push({
            path: [...path],
            message: `expected array, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
            suggestions: [],
          });
        }
        path.pop();
      })(data.solutions);
    } else {
      errors.push({
        path: [...path],
        message: `missing required property "solutions"`,
        suggestions: [],
      });
    }
    if ('count' in data) {
      ((data: unknown): void => {
        path.push('count');
        if (typeof data === 'number') {
          if (data >= 0 && data <= 65535) {
            if (!Number.isInteger(data)) {
              errors.push({
                path: [...path],
                message: `value ${data} is not an unsigned integer`,
                suggestions: [],
              });
            }
          } else {
            errors.push({
              path: [...path],
              message: `value ${data} out of range for uint16`,
              suggestions: [],
            });
          }
        } else {
          errors.push({
            path: [...path],
            message: `expected uint16, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
            suggestions: [],
          });
        }
        path.pop();
      })(data.count);
    } else {
      errors.push({
        path: [...path],
        message: `missing required property "count"`,
        suggestions: [],
      });
    }
    {
      /* properties */ const dataKeys = new Set(Object.keys(data));
      const allowedKeys = new Set(['solutions', 'count']);
      const extraKeys = dataKeys.difference(allowedKeys);
      if (extraKeys.size > 0) {
        errors.push({
          path: [...path],
          message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
          suggestions: [...allowedKeys],
        });
      }
    }
  } else {
    errors.push({
      path: [...path],
      message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
      suggestions: [],
    });
  }
}

function validate_identifier(data: unknown, path: Path, errors: Errors): void {
  if (!(typeof data === 'string')) {
    errors.push({
      path: [...path],
      message: `expected string, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
      suggestions: [],
    });
  }
}

function validate_derivation_term(data: unknown, path: Path, errors: Errors): void {
  if (
    typeof data === 'object' &&
    data !== null &&
    Object.getPrototypeOf(data) === Object.prototype
  ) {
    if ('is' in data) {
      ((data: unknown): void => {
        path.push('is');
        {
          /* enum */ const enum_ = ['con', 'lit', 'var'];
          if (typeof data === 'string') {
            if (!enum_.includes(data)) {
              errors.push({ path: [...path], message: `unexpected "${data}"`, suggestions: enum_ });
            }
          } else {
            errors.push({
              path: [...path],
              message: `unexpected ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
              suggestions: enum_,
            });
          }
        }
        path.pop();
      })(data.is);
      switch (data.is) {
        case 'con': {
          if ('from' in data) {
            ((data: unknown): void => {
              path.push('from');
              validate_identifier(data, path, errors);
              path.pop();
            })(data.from);
          } else {
            errors.push({
              path: [...path],
              message: `missing required property "from"`,
              suggestions: [],
            });
          }
          if ('tag' in data) {
            ((data: unknown): void => {
              path.push('tag');
              validate_identifier(data, path, errors);
              path.pop();
            })(data.tag);
          } else {
            errors.push({
              path: [...path],
              message: `missing required property "tag"`,
              suggestions: [],
            });
          }
          if ('args' in data) {
            ((data: unknown): void => {
              path.push('args');
              if (Array.isArray(data)) {
                for (const [key, value] of data.entries()) {
                  path.push(key);
                  const data = value;
                  validate_derivation_term(data, path, errors);
                  path.pop();
                }
              } else {
                errors.push({
                  path: [...path],
                  message: `expected array, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                  suggestions: [],
                });
              }
              path.pop();
            })(data.args);
          } else {
            errors.push({
              path: [...path],
              message: `missing required property "args"`,
              suggestions: [],
            });
          }
          {
            /* properties */ const dataKeys = new Set(Object.keys(data));
            const allowedKeys = new Set(['from', 'tag', 'args', 'is']);
            const extraKeys = dataKeys.difference(allowedKeys);
            if (extraKeys.size > 0) {
              errors.push({
                path: [...path],
                message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
                suggestions: [...allowedKeys],
              });
            }
          }
          break;
        }
        case 'lit': {
          if ('id' in data) {
            ((data: unknown): void => {
              path.push('id');
              validate_identifier(data, path, errors);
              path.pop();
            })(data.id);
          } else {
            errors.push({
              path: [...path],
              message: `missing required property "id"`,
              suggestions: [],
            });
          }
          {
            /* properties */ const dataKeys = new Set(Object.keys(data));
            const allowedKeys = new Set(['id', 'is']);
            const extraKeys = dataKeys.difference(allowedKeys);
            if (extraKeys.size > 0) {
              errors.push({
                path: [...path],
                message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
                suggestions: [...allowedKeys],
              });
            }
          }
          break;
        }
        case 'var': {
          if ('id' in data) {
            ((data: unknown): void => {
              path.push('id');
              validate_identifier(data, path, errors);
              path.pop();
            })(data.id);
          } else {
            errors.push({
              path: [...path],
              message: `missing required property "id"`,
              suggestions: [],
            });
          }
          if ('counter' in data) {
            ((data: unknown): void => {
              path.push('counter');
              if (typeof data === 'number') {
                if (data >= 0 && data <= 4294967295) {
                  if (!Number.isInteger(data)) {
                    errors.push({
                      path: [...path],
                      message: `value ${data} is not an unsigned integer`,
                      suggestions: [],
                    });
                  }
                } else {
                  errors.push({
                    path: [...path],
                    message: `value ${data} out of range for uint32`,
                    suggestions: [],
                  });
                }
              } else {
                errors.push({
                  path: [...path],
                  message: `expected uint32, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
                  suggestions: [],
                });
              }
              path.pop();
            })(data.counter);
          } else {
            errors.push({
              path: [...path],
              message: `missing required property "counter"`,
              suggestions: [],
            });
          }
          {
            /* properties */ const dataKeys = new Set(Object.keys(data));
            const allowedKeys = new Set(['id', 'counter', 'is']);
            const extraKeys = dataKeys.difference(allowedKeys);
            if (extraKeys.size > 0) {
              errors.push({
                path: [...path],
                message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
                suggestions: [...allowedKeys],
              });
            }
          }
          break;
        }
      }
    } else {
      errors.push({
        path: [...path],
        message: `missing discriminator "is"`,
        suggestions: ['con', 'lit', 'var'],
      });
    }
  } else {
    errors.push({
      path: [...path],
      message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
      suggestions: [],
    });
  }
}

function validate_derivation(data: unknown, path: Path, errors: Errors): void {
  if (
    typeof data === 'object' &&
    data !== null &&
    Object.getPrototypeOf(data) === Object.prototype
  ) {
    if ('relation' in data) {
      ((data: unknown): void => {
        path.push('relation');
        validate_identifier(data, path, errors);
        path.pop();
      })(data.relation);
    } else {
      errors.push({
        path: [...path],
        message: `missing required property "relation"`,
        suggestions: [],
      });
    }
    if ('rule' in data) {
      ((data: unknown): void => {
        path.push('rule');
        validate_identifier(data, path, errors);
        path.pop();
      })(data.rule);
    } else {
      errors.push({
        path: [...path],
        message: `missing required property "rule"`,
        suggestions: [],
      });
    }
    if ('args' in data) {
      ((data: unknown): void => {
        path.push('args');
        if (Array.isArray(data)) {
          for (const [key, value] of data.entries()) {
            path.push(key);
            const data = value;
            validate_derivation_term(data, path, errors);
            path.pop();
          }
        } else {
          errors.push({
            path: [...path],
            message: `expected array, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
            suggestions: [],
          });
        }
        path.pop();
      })(data.args);
    } else {
      errors.push({
        path: [...path],
        message: `missing required property "args"`,
        suggestions: [],
      });
    }
    if ('premises' in data) {
      ((data: unknown): void => {
        path.push('premises');
        if (Array.isArray(data)) {
          for (const [key, value] of data.entries()) {
            path.push(key);
            const data = value;
            validate_derivation(data, path, errors);
            path.pop();
          }
        } else {
          errors.push({
            path: [...path],
            message: `expected array, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
            suggestions: [],
          });
        }
        path.pop();
      })(data.premises);
    } else {
      errors.push({
        path: [...path],
        message: `missing required property "premises"`,
        suggestions: [],
      });
    }
    {
      /* properties */ const dataKeys = new Set(Object.keys(data));
      const allowedKeys = new Set(['relation', 'rule', 'args', 'premises']);
      const extraKeys = dataKeys.difference(allowedKeys);
      if (extraKeys.size > 0) {
        errors.push({
          path: [...path],
          message: `unexpected properties: "${[...extraKeys].map(x => x.toString()).join('", "')}"`,
          suggestions: [...allowedKeys],
        });
      }
    }
  } else {
    errors.push({
      path: [...path],
      message: `expected JSON object, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`,
      suggestions: [],
    });
  }
}
